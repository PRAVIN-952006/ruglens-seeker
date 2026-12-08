import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ATTESTATIONS_FILE = path.join(__dirname, "attestations.json");
const attestationsByMint = new Map();

export function loadAttestationsFromDisk() {
  try {
    if (!fs.existsSync(ATTESTATIONS_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(ATTESTATIONS_FILE, "utf8"));
    if (raw && typeof raw === "object") {
      for (const [mint, list] of Object.entries(raw)) {
        if (Array.isArray(list)) attestationsByMint.set(mint, list.slice(0, 50));
      }
    }
  } catch {}
}

function persistAttestationsToDisk() {
  try {
    const obj = Object.fromEntries(attestationsByMint.entries());
    fs.writeFileSync(ATTESTATIONS_FILE, JSON.stringify(obj, null, 2), "utf8");
  } catch {
    // Ephemeral filesystems are fine; in-memory Map remains authoritative
  }
}

export function getCommunityAuditsSummary(mint) {
  const list = attestationsByMint.get(mint) || [];
  const count = list.length;
  const sgtCount = list.filter((x) => x.isSgt).length;
  const avgScore =
    count > 0 ? Math.round(list.reduce((acc, x) => acc + Number(x.score || 0), 0) / count) : null;
  return {
    mint,
    count,
    sgtCount,
    avgScore,
    items: list.slice(0, 10),
  };
}

export function addVerifiedAttestation(entry) {
  const existing = attestationsByMint.get(entry.mint) || [];
  const next = [entry, ...existing.filter((x) => x.signature !== entry.signature)].slice(0, 50);
  attestationsByMint.set(entry.mint, next);
  persistAttestationsToDisk();
  return getCommunityAuditsSummary(entry.mint);
}
