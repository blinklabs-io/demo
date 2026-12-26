import { Core } from "@blaze-cardano/sdk";
import { blockfrostFetch } from "../dingo/blockfrost";
import { DINGO_NETWORK } from "../dingo/config";
import { parseOutpoint, readScriptOutpoint } from "../dingo/ownedScriptOutputs";
import { assertDingoTransactionBackends } from "../dingo/walletSession";
import { decodeMuesliOrder, MUESLI_ORDER_ADDRESS, MUESLI_ORDER_HASH, type MuesliRow } from "./data";

export async function assertMuesliMainnet() {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("MuesliSwap orders require Cardano Mainnet.");
  await assertDingoTransactionBackends();
  const script = await blockfrostFetch<{ script_hash: string; type: string }>(`/api/v0/scripts/${MUESLI_ORDER_HASH}`);
  if (script.script_hash !== MUESLI_ORDER_HASH || script.type !== "plutusV2") throw new Error("Dingo did not verify the active MuesliSwap order book.");
}
async function datum(hash: string, signal?: AbortSignal) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error("Invalid Muesli order datum hash.");
  const response = await blockfrostFetch<{ cbor: string }>(`/api/v0/scripts/datum/${hash}/cbor`, { signal });
  if (!/^(?:[a-f0-9]{2}){1,32768}$/.test(response.cbor)) throw new Error("Invalid Muesli order datum CBOR.");
  const data = Core.PlutusData.fromCbor(Core.HexBlob(response.cbor));
  if (String(data.hash()) !== hash) throw new Error("Dingo returned the wrong Muesli datum.");
  return data;
}
function row(utxo: Core.TransactionUnspentOutput): MuesliRow {
  const output = utxo.output();
  return { address: output.address().toBech32(), tx_hash: String(utxo.input().transactionId()), output_index: Number(utxo.input().index()), data_hash: output.datum()?.asDataHash() ? String(output.datum()!.asDataHash()) : null, amount: [{ unit: "lovelace", quantity: String(output.amount().coin()) }, ...[...(output.amount().multiasset() ?? [])].map(([unit, quantity]) => ({ unit: String(unit), quantity: String(quantity) }))] };
}
export async function readMuesliOrder(point: string, signal?: AbortSignal) {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("MuesliSwap orders require Cardano Mainnet.");
  const utxo = await readScriptOutpoint(parseOutpoint(point), "MuesliSwap order", signal);
  const output = row(utxo);
  if (!output.data_hash) throw new Error("MuesliSwap order has no datum hash.");
  return decodeMuesliOrder(output, await datum(output.data_hash, signal), utxo);
}
export async function readMuesliPage(page = 1, signal?: AbortSignal) {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("MuesliSwap orders require Cardano Mainnet.");
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) throw new Error("Invalid order page.");
  const rows = await blockfrostFetch<MuesliRow[]>(`/api/v0/addresses/${MUESLI_ORDER_ADDRESS}/utxos?count=20&page=${page}&order=desc`, { signal });
  if (!Array.isArray(rows) || rows.length > 20) throw new Error("Invalid MuesliSwap order page.");
  const orders: Awaited<ReturnType<typeof readMuesliOrder>>[] = [], errors: string[] = [];
  // Bound datum reads so one catalog page cannot monopolize Dingo's read lane.
  for (let index = 0; index < rows.length; index += 2) {
    await Promise.all(rows.slice(index, index + 2).map(async (item) => {
      try {
        if (!item.data_hash) throw new Error("Output has no datum hash.");
        orders.push(decodeMuesliOrder(item, await datum(item.data_hash, signal)));
      } catch (cause) { errors.push(`${item.tx_hash}#${item.output_index}: ${cause instanceof Error ? cause.message : "Unsupported order."}`); }
    }));
  }
  return { orders: orders.sort((a, b) => rows.findIndex(row => `${row.tx_hash}#${row.output_index}` === a.point) - rows.findIndex(row => `${row.tx_hash}#${row.output_index}` === b.point)), errors, hasNext: rows.length === 20 };
}
