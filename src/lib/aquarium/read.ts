import { Core } from "@blaze-cardano/sdk";
import { blockfrostFetch } from "../dingo/blockfrost";
import { DINGO_NETWORK } from "../dingo/config";
import { parseOutpoint, readScriptOutpoint } from "../dingo/ownedScriptOutputs";
import { assertDingoTransactionBackends } from "../dingo/walletSession";
import { AQUARIUM_TANK_ADDRESS, AQUARIUM_TANK_HASH, decodeAquariumTank, type AquariumRow } from "./data";

export async function assertAquariumMainnet() {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("Aquarium tanks require Cardano Mainnet.");
  await assertDingoTransactionBackends();
  const script = await blockfrostFetch<{ script_hash: string; type: string }>(`/api/v0/scripts/${AQUARIUM_TANK_HASH}`);
  if (script.script_hash !== AQUARIUM_TANK_HASH || script.type !== "plutusV3") throw new Error("Dingo did not verify the active Aquarium tank deployment.");
}
function row(utxo: Core.TransactionUnspentOutput): AquariumRow {
  const output = utxo.output();
  return { address: output.address().toBech32(), tx_hash: String(utxo.input().transactionId()), output_index: Number(utxo.input().index()), inline_datum: output.datum()?.asInlineData()?.toCbor() ?? null, data_hash: output.datum()?.asInlineData() ? String(output.datum()!.asInlineData()!.hash()) : null, amount: [{ unit: "lovelace", quantity: String(output.amount().coin()) }, ...[...(output.amount().multiasset() ?? [])].map(([unit, quantity]) => ({ unit: String(unit), quantity: String(quantity) }))] };
}
export async function readAquariumTank(point: string, signal?: AbortSignal) {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("Aquarium tanks require Cardano Mainnet.");
  const utxo = await readScriptOutpoint(parseOutpoint(point), "Aquarium tank", signal);
  return decodeAquariumTank(row(utxo), utxo);
}
export async function readAquariumPage(page = 1, signal?: AbortSignal) {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("Aquarium tanks require Cardano Mainnet.");
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) throw new Error("Invalid Aquarium tank page.");
  const rows = await blockfrostFetch<AquariumRow[]>(`/api/v0/addresses/${AQUARIUM_TANK_ADDRESS}/utxos?count=20&page=${page}&order=desc`, { signal });
  if (!Array.isArray(rows) || rows.length > 20) throw new Error("Invalid Aquarium tank page.");
  const tanks: ReturnType<typeof decodeAquariumTank>[] = [], errors: string[] = [];
  for (const item of rows) {
    try { tanks.push(decodeAquariumTank(item)); }
    catch (cause) { errors.push(`${item.tx_hash}#${item.output_index}: ${cause instanceof Error ? cause.message : "Unsupported tank."}`); }
  }
  return { tanks, errors, hasNext: rows.length === 20 };
}
