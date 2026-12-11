import test from "node:test";
import assert from "node:assert/strict";
import { computeSafetyVerdict, isValidSolanaAddress } from "../server.js";
import { computeRawSellAmount } from "../jupiter-check.js";
import { normalizeCluster } from "../solana-rpc.js";

test("computeSafetyVerdict scores deep, renounced, sellable token as SAFE", () => {
  const verdict = computeSafetyVerdict({
    tokenInfo: { data: { attributes: { gt_score: 88 } } },
    topPools: {
      data: [
        {
          attributes: {
            reserve_in_usd: "2500000",
            pool_created_at: new Date(Date.now() - 120 * 86_400_000).toISOString(),
          },
        },
      ],
    },
    topHolders: { data: { attributes: { holders: [{ percentage: 8 }, { percentage: 6 }] } } },
    recentTrades: {
      data: [
        { attributes: { kind: "buy", volume_in_usd: "12000" } },
        { attributes: { kind: "sell", volume_in_usd: "8000" } },
      ],
    },
    onChainMint: { verifiedOnChain: true, isToken2022: false, mintAuthority: null, freezeAuthority: null },
    sellCheck: { sellable: true, status: "VERIFIED_SELLABLE", priceImpactPct: 0.12, routeLabel: "Raydium", simulatedUsd: 100 },
  });

  assert.equal(verdict.score, 100);
  assert.equal(verdict.rating, "SAFE");
  assert.ok(verdict.flags.some((f) => f.label.includes("Mint & freeze renounced")));
  assert.ok(verdict.flags.some((f) => f.label.includes("Verified sellable on Jupiter")));
});

test("computeSafetyVerdict flags honeypot + active authorities + thin liquidity as HIGH_RISK", () => {
  const verdict = computeSafetyVerdict({
    tokenInfo: { data: { attributes: { gt_score: 25 } } },
    topPools: {
      data: [
        {
          attributes: {
            reserve_in_usd: "3500",
            pool_created_at: new Date(Date.now() - 0.5 * 86_400_000).toISOString(),
          },
        },
      ],
    },
    topHolders: { data: { attributes: { holders: [{ percentage: 72 }] } } },
    recentTrades: { data: [] },
    onChainMint: {
      verifiedOnChain: true,
      isToken2022: true,
      mintAuthority: "MintAuth1111111111111111111111111111111111",
      freezeAuthority: "FreezeAuth11111111111111111111111111111111",
    },
    sellCheck: { sellable: false, status: "UNSELLABLE", priceImpactPct: null, routeLabel: "None", simulatedUsd: 100 },
  });

  assert.equal(verdict.rating, "HIGH_RISK");
  assert.equal(verdict.score, 0);
  assert.ok(verdict.flags.some((f) => f.label.includes("Honeypot risk")));
});

test("computeRawSellAmount never produces scientific notation for micro-cap memecoins", () => {
  const micro = computeRawSellAmount(0.000000001, 9, 100);
  assert.match(micro, /^\d+$/);
  assert.ok(!micro.includes("e"));
  assert.ok(!micro.includes("E"));
  assert.equal(micro, "100000000000000000000");

  const normal = computeRawSellAmount(1.0, 6, 100);
  assert.equal(normal, "100000000");
});

test("normalizeCluster supports mainnet, testnet, and devnet", () => {
  assert.equal(normalizeCluster("solana:mainnet"), "mainnet");
  assert.equal(normalizeCluster("mainnet-beta"), "mainnet");
  assert.equal(normalizeCluster("solana:testnet"), "testnet");
  assert.equal(normalizeCluster("testnet"), "testnet");
  assert.equal(normalizeCluster("solana:devnet"), "devnet");
});

test("isValidSolanaAddress validates Base58 mint format", () => {
  assert.equal(isValidSolanaAddress("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"), true);
  assert.equal(isValidSolanaAddress("not-a-mint!"), false);
});
