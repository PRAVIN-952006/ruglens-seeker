const CG_WS_URL = "wss://stream.coingecko.com/v1";

let cgWs = null;
let wsConnected = false;
let wsLastMessageAt = 0;
let wsReconnectDelay = 2_000;
let wsReconnectTimer = null;
let activeApiKey = "";
let wsRuntime = "none";

const wsSubscribedPools = new Set();
const wsTradesByPool = new Map();
const wsNewTokens = [];
const sseTradeClients = new Map();
const sseNewTokenClients = new Set();

function isValidSolanaAddr(addr) {
  return typeof addr === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr);
}

async function resolveWebSocketCtor() {
  if (typeof globalThis.WebSocket === "function") {
    wsRuntime = "native-node-ws";
    return globalThis.WebSocket;
  }
  try {
    const mod = await import("ws");
    wsRuntime = "ws-package";
    return mod.default || mod.WebSocket || null;
  } catch {
    wsRuntime = "unavailable";
    return null;
  }
}

function sendWsJson(obj) {
  if (cgWs && cgWs.readyState === 1) {
    try {
      cgWs.send(JSON.stringify(obj));
    } catch {}
  }
}

function broadcastSse(clientSet, eventName, payload) {
  if (!clientSet || clientSet.size === 0) return;
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clientSet) {
    try {
      res.write(frame);
    } catch {
      clientSet.delete(res);
    }
  }
}

export function subscribePoolOnWs(poolAddress) {
  if (!poolAddress || !isValidSolanaAddr(poolAddress)) return;
  if (wsSubscribedPools.size >= 40 && !wsSubscribedPools.has(poolAddress)) {
    const oldest = wsSubscribedPools.values().next().value;
    if (oldest) wsSubscribedPools.delete(oldest);
  }
  const already = wsSubscribedPools.has(poolAddress);
  wsSubscribedPools.add(poolAddress);
  if (!already && wsConnected) {
    sendWsJson({
      command: "message",
      identifier: JSON.stringify({ channel: "OnchainTrade" }),
      data: JSON.stringify({
        "network_id:pool_addresses": Array.from(wsSubscribedPools).map((p) => `solana:${p}`),
        action: "set_pools",
      }),
    });
  }
}

export function getWsTradesForPool(poolAddress) {
  return wsTradesByPool.get(poolAddress) || [];
}

export function getWsNewTokens() {
  return wsNewTokens;
}

export function getWsStatus() {
  return {
    wsConnected,
    wsRuntime,
    wsSubscribedPools: wsSubscribedPools.size,
    wsLastMessageAt: wsLastMessageAt || null,
  };
}

export function attachTradeSseClient(poolAddress, req, res) {
  subscribePoolOnWs(poolAddress);
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "Access-Control-Allow-Origin": "*",
  });
  res.write(`event: status\ndata: ${JSON.stringify({ poolAddress, wsConnected })}\n\n`);
  if (!sseTradeClients.has(poolAddress)) sseTradeClients.set(poolAddress, new Set());
  sseTradeClients.get(poolAddress).add(res);
  const heartbeat = setInterval(() => {
    try {
      res.write(": keepalive\n\n");
    } catch {}
  }, 20_000);
  req.on("close", () => {
    clearInterval(heartbeat);
    sseTradeClients.get(poolAddress)?.delete(res);
  });
}

export function attachNewTokenSseClient(req, res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "Access-Control-Allow-Origin": "*",
  });
  res.write(`event: snapshot\ndata: ${JSON.stringify({ wsConnected, tokens: wsNewTokens })}\n\n`);
  sseNewTokenClients.add(res);
  const heartbeat = setInterval(() => {
    try {
      res.write(": keepalive\n\n");
    } catch {}
  }, 20_000);
  req.on("close", () => {
    clearInterval(heartbeat);
    sseNewTokenClients.delete(res);
  });
}

function scheduleWsReconnect() {
  if (wsReconnectTimer || !activeApiKey) return;
  wsReconnectTimer = setTimeout(() => {
    wsReconnectTimer = null;
    wsReconnectDelay = Math.min(wsReconnectDelay * 1.5, 30_000);
    void initCoinGeckoWebSocket(activeApiKey);
  }, wsReconnectDelay);
}

export async function initCoinGeckoWebSocket(apiKey) {
  activeApiKey = apiKey || "";
  if (!activeApiKey) return;
  if (cgWs && (cgWs.readyState === 0 || cgWs.readyState === 1)) return;

  const WS = await resolveWebSocketCtor();
  if (!WS) {
    console.warn("[RugLens WS v1.2.0] WebSocket runtime unavailable; using REST fallback");
    return;
  }

  try {
    const queryParam = "x_cg_pro_api_key";
    cgWs = new WS(`${CG_WS_URL}?${queryParam}=${encodeURIComponent(activeApiKey)}`);

    cgWs.addEventListener("open", () => {
      wsConnected = true;
      wsReconnectDelay = 2_000;
      console.log(`[RugLens WS v1.2.0] Connected to CoinGecko Analyst WebSocket (${wsRuntime})`);

      sendWsJson({
        command: "subscribe",
        identifier: JSON.stringify({ channel: "OnchainTrade" }),
      });
      sendWsJson({
        command: "subscribe",
        identifier: JSON.stringify({ channel: "OnchainNewToken" }),
      });

      setTimeout(() => {
        if (wsSubscribedPools.size > 0 && wsConnected) {
          sendWsJson({
            command: "message",
            identifier: JSON.stringify({ channel: "OnchainTrade" }),
            data: JSON.stringify({
              "network_id:pool_addresses": Array.from(wsSubscribedPools).map((p) => `solana:${p}`),
              action: "set_pools",
            }),
          });
        }
      }, 1_000);
    });

    cgWs.addEventListener("message", (event) => {
      wsLastMessageAt = Date.now();
      let msg;
      try {
        const raw = typeof event.data === "string" ? event.data : String(event.data || "");
        msg = JSON.parse(raw);
      } catch {
        return;
      }

      if (msg.type === "ping" || msg.type === "welcome" || msg.type === "confirm_subscription") return;

      const payload = msg.message || msg;
      const channelType = payload?.c || msg?.c;

      if (channelType === "G2" && (payload.n === "solana" || payload.network === "solana")) {
        const poolAddr = payload.pa || payload.pool_address;
        if (!poolAddr) return;
        const volUsd = Number(payload.vo || payload.volume_in_usd || 0);
        const trade = {
          txHash: payload.tx || payload.tx_hash || `ws-${Date.now()}`,
          kind: payload.ty === "s" || payload.kind === "sell" ? "sell" : "buy",
          volumeUsd: volUsd,
          priceUsd: Number(payload.pu || payload.price_usd || 0),
          timestamp: payload.t ? new Date(Number(payload.t) * 1000).toISOString() : new Date().toISOString(),
          isWhale: volUsd >= 5_000,
          source: "ws",
        };
        const existing = wsTradesByPool.get(poolAddr) || [];
        const deduped = [trade, ...existing.filter((x) => x.txHash !== trade.txHash)].slice(0, 25);
        wsTradesByPool.set(poolAddr, deduped);
        broadcastSse(sseTradeClients.get(poolAddr), "trade", trade);
      }

      if (channelType === "G4" && (payload.n === "solana" || payload.network === "solana")) {
        const item = {
          tokenAddress: payload.ta || payload.token_address || "",
          poolAddress: payload.pa || payload.pool_address || "",
          name: payload.name || payload.s || "New Solana Token",
          symbol: payload.s || payload.symbol || "NEW",
          priceUsd: Number(payload.p || payload.price_usd || 0),
          reserveUsd: Number(payload.l || payload.reserve_in_usd || 0),
          timestamp: new Date().toISOString(),
          source: "ws",
        };
        if (item.tokenAddress) {
          wsNewTokens.unshift(item);
          if (wsNewTokens.length > 20) wsNewTokens.pop();
          broadcastSse(sseNewTokenClients, "new_token", item);
        }
      }
    });

    cgWs.addEventListener("close", () => {
      wsConnected = false;
      scheduleWsReconnect();
    });

    cgWs.addEventListener("error", () => {
      wsConnected = false;
    });
  } catch {
    wsConnected = false;
    scheduleWsReconnect();
  }
}
