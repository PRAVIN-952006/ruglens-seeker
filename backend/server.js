import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Minimal .env loader (zero external dependencies)
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx > 0) {
      const k = trimmed.slice(0, idx).trim();
      const v = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

const PORT = Number(process.env.PORT || 8787);
const API_KEY = process.env.COINGECKO_API_KEY || "";
const CACHE_TTL_MS = Number(process.env.CACHE_TTL_MS || 30_000);
const CG_BASE = "https://pro-api.coingecko.com/api/v3";

// In-memory TTL cache to stay well inside Analyst 500 RPM limits
const cache = new Map();

function getCached(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    cache.delete(key);
    return null;
  }
  return hit.data;
}

function setCached(key, data, ttl = CACHE_TTL_MS) {
  cache.set(key, { data, expiresAt: Date.now() + ttl });
}

async function cgFetch(endpoint, ttl = CACHE_TTL_MS) {
  if (!API_KEY) {
    throw new Error("COINGECKO_API_KEY is not configured in backend/.env");
  }
  const hit = getCached(endpoint);
  if (hit) return { data: hit, cached: true };

  const res = await fetch(`${CG_BASE}${endpoint}`, {
    headers: {
      accept: "application/json",
      "x-cg-pro-api-key": API_KEY,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`CoinGecko ${res.status}: ${text.slice(0, 240)}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  setCached(endpoint, data, ttl);
  return { data, cached: false };
}

function isValidSolanaAddress(addr) {
  return typeof addr === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr);
}

/**
 * Computes a transparent, data-grounded 0-100 Pre-Swap Safety Score
 * directly from CoinGecko Token Info, Top Pools, Top Holders, and Recent Trades.
 */
function computeSafetyVerdict({ tokenInfo, topPools, topHolders, recentTrades }) {
  const attrs = tokenInfo?.data?.attributes || {};
  const flags = [];
  let score = 100;

  // 1. Liquidity check
  const primaryPool = topPools?.data?.[0]?.attributes || {};
  const reserveUsd = Number(primaryPool.reserve_in_usd || attrs.total_reserve_in_usd || 0);
  if (reserveUsd < 10_000) {
    score -= 35;
    flags.push({ level: "HIGH", label: "Very thin liquidity", detail: `Primary pool has only $${reserveUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} USD reserve.` });
  } else if (reserveUsd < 100_000) {
    score -= 15;
    flags.push({ level: "MEDIUM", label: "Moderate liquidity", detail: `Primary pool reserve is $${reserveUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} USD.` });
  } else {
    flags.push({ level: "OK", label: "Deep pool liquidity", detail: `$${reserveUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })} USD locked in top pool.` });
  }

  // 2. Pool age check
  const createdAt = primaryPool.pool_created_at ? new Date(primaryPool.pool_created_at) : null;
  const ageDays = createdAt ? Math.max(0, (Date.now() - createdAt.getTime()) / 86_400_000) : null;
  if (ageDays !== null && ageDays < 3) {
    score -= 20;
    flags.push({ level: "HIGH", label: "Brand-new pool", detail: `Top pool is only ${ageDays.toFixed(1)} days old.` });
  } else if (ageDays !== null && ageDays < 14) {
    score -= 8;
    flags.push({ level: "MEDIUM", label: "Young pool", detail: `Top pool is ${ageDays.toFixed(1)} days old.` });
  } else if (ageDays !== null) {
    flags.push({ level: "OK", label: "Established pool age", detail: `Top pool has traded for ${Math.floor(ageDays)} days.` });
  }

  // 3. Security authorities (mintable / freezeable from CoinGecko token info)
  const mintAuth = attrs.mint_authority;
  const freezeAuth = attrs.freeze_authority;
  if (mintAuth && mintAuth !== "no" && mintAuth !== "renounced" && mintAuth !== null) {
    score -= 20;
    flags.push({ level: "HIGH", label: "Mint authority active", detail: "Token supply can still be minted by an authority." });
  }
  if (freezeAuth && freezeAuth !== "no" && freezeAuth !== "renounced" && freezeAuth !== null) {
    score -= 20;
    flags.push({ level: "HIGH", label: "Freeze authority active", detail: "Token accounts can be frozen by an authority." });
  }

  // 4. Top-10 holder concentration
  const holderList = topHolders?.data?.attributes?.holders || [];
  let top10Pct = null;
  if (holderList.length > 0) {
    top10Pct = holderList
      .slice(0, 10)
      .reduce((acc, h) => acc + Number(h.percentage || 0), 0);
    if (top10Pct > 60) {
      score -= 25;
      flags.push({ level: "HIGH", label: "Extreme whale concentration", detail: `Top 10 holders control ${top10Pct.toFixed(1)}% of supply.` });
    } else if (top10Pct > 35) {
      score -= 10;
      flags.push({ level: "MEDIUM", label: "Elevated holder concentration", detail: `Top 10 holders control ${top10Pct.toFixed(1)}% of supply.` });
    } else {
      flags.push({ level: "OK", label: "Healthy holder distribution", detail: `Top 10 holders hold ${top10Pct.toFixed(1)}% of supply.` });
    }
  }

  // 5. Recent sell pressure from live pool trades
  const trades = recentTrades?.data || [];
  let buys = 0;
  let sells = 0;
  let buyVol = 0;
  let sellVol = 0;
  for (const t of trades) {
    const ta = t.attributes || {};
    const vol = Number(ta.volume_in_usd || 0);
    if (ta.kind === "buy") {
      buys++;
      buyVol += vol;
    } else if (ta.kind === "sell") {
      sells++;
      sellVol += vol;
    }
  }
  const totalVol = buyVol + sellVol;
  const sellRatio = totalVol > 0 ? (sellVol / totalVol) * 100 : null;
  if (sellRatio !== null && sellRatio > 75 && sells >= 5) {
    score -= 15;
    flags.push({ level: "HIGH", label: "Heavy recent sell pressure", detail: `${sellRatio.toFixed(0)}% of recent volume (${sells} sells vs ${buys} buys) is sell-side.` });
  } else if (sellRatio !== null) {
    flags.push({ level: "OK", label: "Balanced recent flow", detail: `${(100 - sellRatio).toFixed(0)}% buy / ${sellRatio.toFixed(0)}% sell across last ${trades.length} trades.` });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const rating = score >= 75 ? "SAFE" : score >= 45 ? "CAUTION" : "HIGH_RISK";

  return {
    score,
    rating,
    reserveUsd,
    ageDays: ageDays !== null ? Number(ageDays.toFixed(1)) : null,
    top10Pct: top10Pct !== null ? Number(top10Pct.toFixed(2)) : null,
    sellRatioPct: sellRatio !== null ? Number(sellRatio.toFixed(1)) : null,
    recentTradeCounts: { buys, sells, buyVolUsd: Math.round(buyVol), sellVolUsd: Math.round(sellVol) },
    flags,
  };
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    return res.end();
  }

  const url = new URL(req.url || "/", `http://${req.headers.host}`);

  try {
    // Health & CoinGecko Analyst connectivity check
    if (url.pathname === "/api/health") {
      const ping = API_KEY ? await cgFetch("/ping", 60_000) : { data: { status: "missing_key" } };
      return sendJson(res, 200, {
        ok: true,
        service: "ruglens-coingecko-proxy",
        coingeckoConnected: Boolean(API_KEY),
        coingeckoPing: ping.data,
        attribution: "Data powered by CoinGecko API",
      });
    }

    // 1. Full Pre-Swap Token Security & Market Scan (single round-trip for mobile)
    // GET /api/solana/scan/:address
    const scanMatch = url.pathname.match(/^\/api\/solana\/scan\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
    if (scanMatch) {
      const address = scanMatch[1];
      const [tokenInfoRes, topPoolsRes, topHoldersRes] = await Promise.allSettled([
        cgFetch(`/onchain/networks/solana/tokens/${address}/info`, 60_000),
        cgFetch(`/onchain/networks/solana/tokens/${address}/pools?page=1`, 30_000),
        cgFetch(`/onchain/networks/solana/tokens/${address}/top_holders?holders=10`, 60_000),
      ]);

      const tokenInfo = tokenInfoRes.status === "fulfilled" ? tokenInfoRes.value.data : null;
      const topPools = topPoolsRes.status === "fulfilled" ? topPoolsRes.value.data : null;
      const topHolders = topHoldersRes.status === "fulfilled" ? topHoldersRes.value.data : null;

      // Also fetch token price + recent trades + OHLCV on primary pool
      const primaryPoolAddr = topPools?.data?.[0]?.attributes?.address || null;
      const [priceRes, tradesRes, ohlcvRes] = await Promise.allSettled([
        cgFetch(`/onchain/simple/networks/solana/token_price/${address}?include_market_cap=true&include_24hr_vol=true&include_24hr_price_change=true`, 15_000),
        primaryPoolAddr
          ? cgFetch(`/onchain/networks/solana/pools/${primaryPoolAddr}/trades`, 15_000)
          : Promise.resolve({ data: null }),
        primaryPoolAddr
          ? cgFetch(`/onchain/networks/solana/pools/${primaryPoolAddr}/ohlcv/hour?aggregate=1&limit=24`, 60_000)
          : Promise.resolve({ data: null }),
      ]);

      const priceData = priceRes.status === "fulfilled" ? priceRes.value.data : null;
      const recentTrades = tradesRes.status === "fulfilled" ? tradesRes.value.data : null;
      const ohlcv = ohlcvRes.status === "fulfilled" ? ohlcvRes.value.data : null;

      const verdict = computeSafetyVerdict({ tokenInfo, topPools, topHolders, recentTrades });
      const attrs = tokenInfo?.data?.attributes || {};
      const pMap = priceData?.data?.attributes || {};
      const priceUsd = Number(pMap.token_prices?.[address] || topPools?.data?.[0]?.attributes?.base_token_price_usd || 0);
      const change24h = Number(pMap.h24_price_change_percentage?.[address] || topPools?.data?.[0]?.attributes?.price_change_percentage?.h24 || 0);
      const vol24h = Number(pMap.h24_volume_usd?.[address] || topPools?.data?.[0]?.attributes?.volume_usd?.h24 || 0);

      return sendJson(res, 200, {
        address,
        token: {
          name: attrs.name || topPools?.data?.[0]?.attributes?.name?.split(" / ")?.[0] || "Unknown Token",
          symbol: attrs.symbol || "???",
          imageUrl: attrs.image_url || null,
          priceUsd,
          change24h,
          vol24h,
          gtScore: attrs.gt_score ?? null,
          websites: attrs.websites || [],
        },
        verdict,
        primaryPool: topPools?.data?.[0]?.attributes
          ? {
              address: primaryPoolAddr,
              name: topPools.data[0].attributes.name,
              dex: topPools.data[0].relationships?.dex?.data?.id || "solana-dex",
              reserveUsd: Number(topPools.data[0].attributes.reserve_in_usd || 0),
              volume24hUsd: Number(topPools.data[0].attributes.volume_usd?.h24 || 0),
              createdAt: topPools.data[0].attributes.pool_created_at || null,
            }
          : null,
        ohlcv24h: (ohlcv?.data?.attributes?.ohlcv_list || []).slice(0, 24).reverse(),
        attribution: "Data powered by CoinGecko API",
      });
    }

    // 2. Trending Solana Pools (Long-Tail Radar tab)
    // GET /api/solana/trending
    if (url.pathname === "/api/solana/trending") {
      const { data, cached } = await cgFetch("/onchain/networks/solana/trending_pools?page=1", 30_000);
      const pools = (data?.data || []).slice(0, 12).map((p) => {
        const a = p.attributes || {};
        const baseId = p.relationships?.base_token?.data?.id || "";
        const tokenAddress = baseId.replace(/^solana_/, "");
        return {
          poolAddress: a.address,
          tokenAddress,
          name: a.name,
          priceUsd: Number(a.base_token_price_usd || 0),
          change24h: Number(a.price_change_percentage?.h24 || 0),
          reserveUsd: Number(a.reserve_in_usd || 0),
          volume24hUsd: Number(a.volume_usd?.h24 || 0),
          createdAt: a.pool_created_at || null,
        };
      });
      return sendJson(res, 200, { cached, pools, attribution: "Data powered by CoinGecko API" });
    }

    // 3. New Solana Pools Megafilter (Analyst-exclusive endpoint!)
    // GET /api/solana/new-pools
    if (url.pathname === "/api/solana/new-pools") {
      const { data, cached } = await cgFetch(
        "/onchain/pools/megafilter?networks=solana&sort=pool_created_at_desc&reserve_in_usd_min=15000&page=1",
        30_000
      );
      const pools = (data?.data || []).slice(0, 12).map((p) => {
        const a = p.attributes || {};
        const baseId = p.relationships?.base_token?.data?.id || "";
        const tokenAddress = baseId.replace(/^solana_/, "");
        return {
          poolAddress: a.address,
          tokenAddress,
          name: a.name,
          priceUsd: Number(a.base_token_price_usd || 0),
          change24h: Number(a.price_change_percentage?.h24 || 0),
          reserveUsd: Number(a.reserve_in_usd || 0),
          volume24hUsd: Number(a.volume_usd?.h24 || 0),
          createdAt: a.pool_created_at || null,
        };
      });
      return sendJson(res, 200, { cached, pools, attribution: "Data powered by CoinGecko API" });
    }

    // 4. Multi-token live price lookup (for connected MWA wallet portfolio)
    // GET /api/solana/prices?addresses=addr1,addr2
    if (url.pathname === "/api/solana/prices") {
      const raw = (url.searchParams.get("addresses") || "").split(",").filter(isValidSolanaAddress).slice(0, 20);
      if (raw.length === 0) return sendJson(res, 400, { error: "Provide valid Solana token addresses" });
      const { data, cached } = await cgFetch(
        `/onchain/simple/networks/solana/token_price/${raw.join(",")}?include_24hr_price_change=true`,
        15_000
      );
      return sendJson(res, 200, { cached, prices: data?.data?.attributes || {}, attribution: "Data powered by CoinGecko API" });
    }

    return sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    return sendJson(res, err.status || 500, { error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`[RugLens Proxy] listening on http://localhost:${PORT} (CoinGecko key loaded: ${Boolean(API_KEY)})`);
});
