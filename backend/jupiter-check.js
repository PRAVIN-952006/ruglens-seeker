import { WRAPPED_SOL_MINT } from "./solana-rpc.js";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const quoteCache = new Map();

export function computeRawSellAmount(priceUsd = 0, decimals = 6, simulatedUsd = 100) {
  const safeDecimals = Math.max(0, Math.min(Number(decimals) || 6, 9));
  const scale = 10n ** BigInt(safeDecimals);
  if (priceUsd > 0 && Number.isFinite(priceUsd)) {
    const tokensForTarget = simulatedUsd / priceUsd;
    if (!Number.isFinite(tokensForTarget) || tokensForTarget <= 0) return "1";
    // Compute in integer micro-units to avoid scientific notation (e.g. "1e+20") in query strings
    const wholeTokens = Math.floor(tokensForTarget);
    const fracTokens = tokensForTarget - wholeTokens;
    const wholeRaw = BigInt(Math.min(wholeTokens, Number.MAX_SAFE_INTEGER)) * scale;
    const fracRaw = BigInt(Math.floor(fracTokens * Number(scale)));
    const total = wholeRaw + fracRaw;
    return (total > 0n ? total : 1n).toString();
  }
  return (10n ** BigInt(Math.min(safeDecimals, 6))).toString();
}

export async function checkJupiterSellability(mintAddress, priceUsd = 0, decimals = 6) {
  const hit = quoteCache.get(mintAddress);
  if (hit && Date.now() < hit.expiresAt) return hit.data;

  const outputMint = mintAddress === USDC_MINT ? WRAPPED_SOL_MINT : USDC_MINT;
  const simulatedUsd = 100;
  const rawAmount = computeRawSellAmount(priceUsd, decimals, simulatedUsd);

  const quoteEndpoints = [
    `https://lite-api.jup.ag/swap/v1/quote?inputMint=${mintAddress}&outputMint=${outputMint}&amount=${rawAmount}&slippageBps=500`,
    `https://quote-api.jup.ag/v6/quote?inputMint=${mintAddress}&outputMint=${outputMint}&amount=${rawAmount}&slippageBps=500`,
  ];

  let result = {
    sellable: null,
    status: "UNAVAILABLE",
    priceImpactPct: null,
    routeLabel: null,
    simulatedUsd,
  };

  for (const endpoint of quoteEndpoints) {
    try {
      const res = await fetch(endpoint, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(5_000),
      });
      const json = await res.json().catch(() => ({}));

      if (
        res.status === 400 &&
        (json.errorCode === "COULD_NOT_FIND_ANY_ROUTE" || /no route/i.test(json.error || ""))
      ) {
        result = {
          sellable: false,
          status: "UNSELLABLE",
          priceImpactPct: null,
          routeLabel: "No Jupiter exit route found",
          simulatedUsd,
        };
        break;
      }

      if (res.ok && json.outAmount) {
        const impactPct = Math.abs(Number(json.priceImpactPct || 0)) * 100;
        const firstAmm = json.routePlan?.[0]?.swapInfo?.label || "Jupiter Aggregator";
        const status =
          impactPct > 25 ? "HIGH_SLIPPAGE" : impactPct > 5 ? "MODERATE_SLIPPAGE" : "VERIFIED_SELLABLE";
        result = {
          sellable: impactPct <= 25,
          status,
          priceImpactPct: Number(impactPct.toFixed(2)),
          routeLabel: firstAmm,
          simulatedUsd,
        };
        break;
      }
    } catch {
      // try fallback Jupiter host
    }
  }

  if (quoteCache.size >= 300) {
    const oldest = quoteCache.keys().next().value;
    if (oldest) quoteCache.delete(oldest);
  }
  quoteCache.set(mintAddress, { data: result, expiresAt: Date.now() + 45_000 });
  return result;
}
