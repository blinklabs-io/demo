import { Core } from "@blaze-cardano/sdk";
import { blockfrostFetch } from "../dingo/blockfrost";
import { readTransactionConfirmation } from "../dingo/transactionConfirmation";

const PREFIX = "demo:snek:submission:v1:";
const INDEXING_GRACE_SLOTS = 600;

export type SnekSubmission = { hash: string; validUntil: number };

// Wallets may rotate change addresses; the stake credential identifies the wallet.
function key(address: string) {
  try {
    const stake = Core.Address.fromBech32(address).getProps().delegationPart;
    if (stake?.type === Core.CredentialType.KeyHash) return PREFIX + "stake:" + String(stake.hash);
  } catch { /* not a decodable base address; key by the address itself */ }
  return PREFIX + address;
}

export function readSnekSubmission(owner: string | null): SnekSubmission | null {
  if (!owner) return null;
  const raw = window.localStorage.getItem(key(owner));
  if (raw === null) return null;
  let value: unknown;
  try { value = JSON.parse(raw); }
  catch { throw new Error("The saved Snek.fun submission is unreadable."); }
  if (!value || typeof value !== "object" || !("hash" in value) || typeof value.hash !== "string" || !/^[a-f0-9]{64}$/.test(value.hash) || !("validUntil" in value) || typeof value.validUntil !== "number" || !Number.isSafeInteger(value.validUntil) || value.validUntil < 0 || value.validUntil > Number.MAX_SAFE_INTEGER - INDEXING_GRACE_SLOTS)
    throw new Error("The saved Snek.fun submission is invalid.");
  return { hash: value.hash, validUntil: value.validUntil };
}

export function recordSnekSubmission(owner: string, submission: SnekSubmission) {
  if (!/^[a-f0-9]{64}$/.test(submission.hash) || !Number.isSafeInteger(submission.validUntil) || submission.validUntil < 0 || submission.validUntil > Number.MAX_SAFE_INTEGER - INDEXING_GRACE_SLOTS) throw new Error("Invalid Snek.fun submission record.");
  const current = readSnekSubmission(owner);
  if (current && current.hash !== submission.hash) throw new Error("Another Snek.fun transaction is still being tracked for this wallet.");
  try { window.localStorage.setItem(key(owner), JSON.stringify(submission)); }
  catch { throw new Error("Save this Snek.fun transaction before submission by enabling browser storage."); }
}

export function clearSnekSubmission(owner: string, hash: string) {
  if (readSnekSubmission(owner)?.hash === hash) window.localStorage.removeItem(key(owner));
}

export async function canClearSnekSubmission(submission: SnekSubmission, signal?: AbortSignal) {
  if (await readTransactionConfirmation(submission.hash, signal)) return true;
  const tip = await blockfrostFetch<{ slot: number }>("/api/v0/blocks/latest", { signal });
  if (!Number.isSafeInteger(tip.slot) || tip.slot < 0) throw new Error("Dingo returned invalid Mainnet timing.");
  return tip.slot > submission.validUntil + INDEXING_GRACE_SLOTS;
}
