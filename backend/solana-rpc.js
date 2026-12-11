const SOLANA_MAINNET_RPC = process.env.SOLANA_MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com";
const SOLANA_DEVNET_RPC = process.env.SOLANA_DEVNET_RPC_URL || "https://api.devnet.solana.com";
const SOLANA_TESTNET_RPC = process.env.SOLANA_TESTNET_RPC_URL || "https://api.testnet.solana.com";

export const SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const WRAPPED_SOL_MINT = "So11111111111111111111111111111111111111112";

const mintCache = new Map();

export function normalizeCluster(cluster = "devnet") {
  const norm = String(cluster || "devnet").toLowerCase().replace(/^solana:/, "");
  if (norm === "mainnet" || norm === "mainnet-beta") return "mainnet";
  if (norm === "testnet") return "testnet";
  return "devnet";
}

export async function solanaRpcCall(method, params, cluster = "mainnet", timeoutMs = 8_000) {
  const norm = normalizeCluster(cluster);
  const rpcUrl =
    norm === "mainnet" ? SOLANA_MAINNET_RPC : norm === "testnet" ? SOLANA_TESTNET_RPC : SOLANA_DEVNET_RPC;
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Solana RPC ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || "Solana RPC error");
  return json.result;
}

export async function fetchOnChainMintInfo(mintAddress) {
  const hit = mintCache.get(mintAddress);
  if (hit && Date.now() < hit.expiresAt) return hit.data;

  try {
    const result = await solanaRpcCall(
      "getAccountInfo",
      [mintAddress, { encoding: "jsonParsed", commitment: "confirmed" }],
      "mainnet",
      5_000
    );

    const val = result?.value;
    const info = val?.data?.parsed?.info;
    if (!val || !info) return null;

    const data = {
      verifiedOnChain: true,
      ownerProgram: val.owner || SPL_TOKEN_PROGRAM,
      isToken2022: val.owner === TOKEN_2022_PROGRAM,
      mintAuthority: info.mintAuthority ?? null,
      freezeAuthority: info.freezeAuthority ?? null,
      decimals: Number(info.decimals ?? 6),
      supply: info.supply || "0",
    };

    if (mintCache.size >= 300) {
      const oldest = mintCache.keys().next().value;
      if (oldest) mintCache.delete(oldest);
    }
    mintCache.set(mintAddress, { data, expiresAt: Date.now() + 120_000 });
    return data;
  } catch {
    return null;
  }
}

export async function fetchWalletHoldingsOnChain(ownerAddress) {
  const [balRes, splRes, t22Res] = await Promise.allSettled([
    solanaRpcCall("getBalance", [ownerAddress, { commitment: "confirmed" }], "mainnet", 10_000),
    solanaRpcCall(
      "getParsedTokenAccountsByOwner",
      [ownerAddress, { programId: SPL_TOKEN_PROGRAM }, { encoding: "jsonParsed", commitment: "confirmed" }],
      "mainnet",
      10_000
    ),
    solanaRpcCall(
      "getParsedTokenAccountsByOwner",
      [ownerAddress, { programId: TOKEN_2022_PROGRAM }, { encoding: "jsonParsed", commitment: "confirmed" }],
      "mainnet",
      10_000
    ),
  ]);

  if (balRes.status === "rejected" && splRes.status === "rejected" && t22Res.status === "rejected") {
    const err = new Error("Solana Mainnet RPC temporarily rate-limited");
    err.status = 502;
    throw err;
  }

  const map = new Map();
  if (balRes.status === "fulfilled") {
    const sol = Number(balRes.value?.value || 0) / 1_000_000_000;
    if (sol >= 0.001) map.set(WRAPPED_SOL_MINT, Number(sol.toFixed(6)));
  }

  const ingest = (res) => {
    if (res.status !== "fulfilled") return;
    for (const acc of res.value?.value || []) {
      const info = acc?.account?.data?.parsed?.info;
      const mint = info?.mint;
      const amt = Number(info?.tokenAmount?.uiAmount || 0);
      const decimals = Number(info?.tokenAmount?.decimals ?? 0);
      if (!mint || !Number.isFinite(amt) || amt <= 0) continue;
      if (decimals === 0 && amt === 1) continue;
      map.set(mint, (map.get(mint) || 0) + amt);
    }
  };
  ingest(splRes);
  ingest(t22Res);

  return Array.from(map.entries())
    .map(([address, balance]) => ({ address, balance }))
    .sort((a, b) => {
      if (a.address === WRAPPED_SOL_MINT) return -1;
      if (b.address === WRAPPED_SOL_MINT) return 1;
      return b.balance - a.balance;
    })
    .slice(0, 20);
}

export function verifyAttestationMemoMatch(memoText, expected = {}) {
  if (typeof memoText !== "string" || !memoText.includes("RugLens")) return false;
  if (expected.mint && !memoText.includes(String(expected.mint).slice(0, 12))) return false;
  if (expected.score !== undefined && expected.score !== null) {
    const scoreToken = `${Math.max(0, Math.min(100, Number(expected.score)))}/100`;
    if (!memoText.includes(scoreToken)) return false;
  }
  if (expected.isSgt && !memoText.includes("|SGT")) return false;
  return true;
}

export async function verifyAttestationOnChain(signature, cluster = "devnet", expected = {}) {
  const targetCluster = normalizeCluster(cluster);
  try {
    const tx = await solanaRpcCall(
      "getTransaction",
      [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }],
      targetCluster,
      6_000
    );
    if (!tx || tx.meta?.err) return false;
    const logs = (tx.meta?.logMessages || []).join("\n");
    if (verifyAttestationMemoMatch(logs, expected)) return true;
    const instructions = tx.transaction?.message?.instructions || [];
    return instructions.some(
      (ix) => typeof ix?.parsed === "string" && verifyAttestationMemoMatch(ix.parsed, expected)
    );
  } catch {
    return false;
  }
}
