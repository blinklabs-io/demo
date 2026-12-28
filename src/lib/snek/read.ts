import { Core } from "@blaze-cardano/sdk";
import type { Cip30WalletApi } from "../dingo/cip30";
import { blockfrostFetch } from "../dingo/blockfrost";
import { DINGO_NETWORK } from "../dingo/config";
import { parseOutpoint, readOwnedScriptPage, readScriptOutpoint, walletScriptIdentity } from "../dingo/ownedScriptOutputs";
import { assertDingoTransactionBackends } from "../dingo/walletSession";
import { decodeSnekOrder, decodeSnekPool, SNEK_ORDER_HASH, SNEK_POOL_ADDRESS, SNEK_POOL_HASH, snekOrderAddress, type SnekRow } from "./data";

export async function assertSnekMainnet() {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("Snek.fun orders require Cardano Mainnet.");
  await assertDingoTransactionBackends();
  const [pool, order] = await Promise.all([SNEK_POOL_HASH, SNEK_ORDER_HASH].map(hash => blockfrostFetch<{ script_hash: string; type: string }>(`/api/v0/scripts/${hash}`)));
  if (pool.script_hash !== SNEK_POOL_HASH || pool.type !== "plutusV2" || order.script_hash !== SNEK_ORDER_HASH || order.type !== "plutusV2") throw new Error("Dingo did not verify the Snek.fun deployment.");
}
function row(utxo: Core.TransactionUnspentOutput): SnekRow {
  const output = utxo.output(), datum = output.datum()?.asInlineData();
  return { address: output.address().toBech32(), tx_hash: String(utxo.input().transactionId()), output_index: Number(utxo.input().index()), amount: [{ unit: "lovelace", quantity: String(output.amount().coin()) }, ...[...(output.amount().multiasset() ?? [])].map(([unit, quantity]) => ({ unit: String(unit), quantity: String(quantity) }))], data_hash: datum ? String(datum.hash()) : null, inline_datum: datum?.toCbor() ?? null };
}
export async function readSnekPool(point: string, signal?: AbortSignal) {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("Snek.fun pools require Cardano Mainnet.");
  const utxo = await readScriptOutpoint(parseOutpoint(point), "Snek.fun pool", signal);
  return decodeSnekPool(row(utxo), utxo);
}
export async function readSnekPoolPage(page = 1, signal?: AbortSignal) {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("Snek.fun pools require Cardano Mainnet.");
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) throw new Error("Invalid Snek.fun pool page.");
  const rows = await blockfrostFetch<SnekRow[]>(`/api/v0/addresses/${SNEK_POOL_ADDRESS}/utxos?count=20&page=${page}&order=desc`, { signal });
  if (!Array.isArray(rows) || rows.length > 20) throw new Error("Invalid Snek.fun pool page.");
  const pools = [], errors = [];
  for (const item of rows) {
    try { pools.push(decodeSnekPool(item)); }
    catch (cause) { errors.push(`${item.tx_hash}#${item.output_index}: ${cause instanceof Error ? cause.message : "Unsupported pool."}`); }
  }
  return { pools, errors, hasNext: rows.length === 20 };
}
export async function readSnekOrder(point: string, signal?: AbortSignal) {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("Snek.fun orders require Cardano Mainnet.");
  const utxo = await readScriptOutpoint(parseOutpoint(point), "Snek.fun order", signal);
  return decodeSnekOrder(row(utxo), utxo);
}
export async function readSnekWalletOrders(api: Cip30WalletApi, expectedOwner: string, cursor = "", signal?: AbortSignal) {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("Snek.fun orders require Cardano Mainnet.");
  const identity = await walletScriptIdentity(api, expectedOwner);
  const addresses = identity.addresses.filter(hex => {
    const address = Core.Address.fromBytes(Core.HexBlob(hex));
    return address.asBase() && address.getProps().delegationPart?.type === Core.CredentialType.KeyHash;
  });
  if (!addresses.length) throw new Error("Snek.fun orders require a Mainnet base address with a stake key.");
  return readOwnedScriptPage({ ...identity, addresses }, snekOrderAddress, (utxo, keys) => {
    const order = decodeSnekOrder(row(utxo), utxo);
    return keys.includes(order.ownerKey) ? order : undefined;
  }, cursor, signal);
}
