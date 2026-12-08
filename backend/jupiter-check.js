import { WRAPPED_SOL_MINT } from "./solana-rpc.js";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const quoteCache = new Map();

export async function checkJupiterSellability(mintAddress, priceUsd = 0, decimals = 6) {
  const hit = quoteCache.get(mintAddress);
  if (hit && Date.now() < hit.expiresAt) return hit.data;

  const outputMint = mintAddress === USDC_MINT ? WRAPPED_SOL_MINT : USDC_MINT;
  const simulatedUsd = 100;
  let rawAmount;
  if (priceUsd > 0 && Number.isFinite(priceUsd)) {
    const tokensFor100 = simulatedUsd / priceUsd;
    rawAmount = Math.max(1, Math.floor(tokensFor100 * 10 ** Math.min(decimals, 9)));
  } else {
    rawAmount = Math.max(1, 10 ** Math.min(decimals, 6));
  }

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
