import test from "node:test";
import assert from "node:assert/strict";
import { computeQuickPoolRisk, computeSafetyVerdict, isValidSolanaAddress, parseTradePriceUsd } from "../server.js";
import { computeRawSellAmount } from "../jupiter-check.js";
import { normalizeCluster, verifyAttestationMemoMatch, WRAPPED_SOL_MINT } from "../solana-rpc.js";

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

test("parseTradePriceUsd uses price_from_in_usd for sells and price_to_in_usd for buys", () => {
  const sellPrice = parseTradePriceUsd({ kind: "sell", price_from_in_usd: "0.194", price_to_in_usd: "58.39" }, 0.19);
  assert.equal(sellPrice, 0.194);
  const buyPrice = parseTradePriceUsd({ kind: "buy", price_from_in_usd: "58.39", price_to_in_usd: "0.195" }, 0.19);
  assert.equal(buyPrice, 0.195);
});

test("computeSafetyVerdict exempts Wrapped SOL from Young pool penalty and flags 66% sell pressure as MEDIUM", () => {
  const verdict = computeSafetyVerdict({
    address: WRAPPED_SOL_MINT,
    tokenInfo: { data: { attributes: { gt_score: 95 } } },
    topPools: {
      data: [
        { attributes: { reserve_in_usd: "500000", pool_created_at: new Date(Date.now() - 2 * 86_400_000).toISOString() } },
      ],
    },
    topHolders: { data: { attributes: { holders: [] } } },
    recentTrades: {
      data: [
        { attributes: { kind: "sell", volume_in_usd: "200" } },
        { attributes: { kind: "sell", volume_in_usd: "200" } },
        { attributes: { kind: "sell", volume_in_usd: "130" } },
        { attributes: { kind: "sell", volume_in_usd: "130" } },
        { attributes: { kind: "buy", volume_in_usd: "340" } },
      ],
    },
    onChainMint: { verifiedOnChain: true, isToken2022: false, mintAuthority: null, freezeAuthority: null },
    sellCheck: { sellable: true, status: "VERIFIED_SELLABLE", priceImpactPct: 0.05, routeLabel: "Orca", simulatedUsd: 100 },
  });

  assert.ok(verdict.flags.some((f) => f.label === "Native Solana asset"));
  assert.ok(verdict.flags.some((f) => f.level === "MEDIUM" && f.label === "Elevated sell pressure"));
  assert.equal(verdict.score, 94);
});

test("verifyAttestationMemoMatch blocks replayed mint, score, or forged SGT tag", () => {
  const memo = "RugLens|v1.2|auditor:pravin.skr|JUP|82/100|SAFE|JUPyiwrYJFsk";
  assert.equal(verifyAttestationMemoMatch(memo, { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", score: 82, isSgt: false }), true);
  assert.equal(verifyAttestationMemoMatch(memo, { mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", score: 82, isSgt: false }), false);
  assert.equal(verifyAttestationMemoMatch(memo, { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", score: 100, isSgt: false }), false);
  assert.equal(verifyAttestationMemoMatch(memo, { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", score: 82, isSgt: true }), false);
  assert.equal(verifyAttestationMemoMatch(memo.replace("|JUP|", "|SGT|JUP|"), { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", score: 82, isSgt: true }), true);
});

test("computeQuickPoolRisk classifies NEW, THIN, CAUTION, and SAFE pools", () => {
  assert.equal(computeQuickPoolRisk(5_000, new Date().toISOString()).riskBadge, "THIN");
  assert.equal(computeQuickPoolRisk(50_000, new Date().toISOString()).riskBadge, "NEW");
  assert.equal(computeQuickPoolRisk(50_000, new Date(Date.now() - 20 * 86_400_000).toISOString()).riskBadge, "CAUTION");
  assert.equal(computeQuickPoolRisk(250_000, new Date(Date.now() - 30 * 86_400_000).toISOString()).riskBadge, "SAFE");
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
