import { Core } from "@blaze-cardano/sdk";
import { pd } from "../kernel/actions";

// The active Mainnet V2 order book (called V4 by Muesli's off-chain API).
export const MUESLI_ORDER_HASH = "00fb107bfbd51b3a5638867d3688e986ba38ff34fb738f5bd42b20d5";
export const MUESLI_ORDER_ADDRESS = "addr1zyq0kyrml023kwjk8zr86d5gaxrt5w8lxnah8r6m6s4jp4g3r6dxnzml343sx8jweqn4vn3fz2kj8kgu9czghx0jrsyqqktyhv";
export const MUESLI_ATTACHED_ADA = 2_650_000n;
const MAX_OUTPUT = 18_446_744_073_709_551_615n;

export type MuesliTerms = { sell: string; buy: string; sellAmount: bigint; buyAmount: bigint; allowPartial: boolean };
export type MuesliRow = { address: string; tx_hash: string; output_index: number; data_hash: string | null; amount: { unit: string; quantity: string }[] };
export type MuesliOrder = { point: string; ownerKey: string; sell: string; buy: string; remaining: bigint; received: bigint; buyAmount: bigint; attachedAda: bigint; allowPartial: boolean; datum: Core.PlutusData; utxo?: Core.TransactionUnspentOutput };

function fields(data: Core.PlutusData, tag: bigint, length: number) {
  const con = data.asConstrPlutusData();
  if (!con || con.getAlternative() !== tag || con.getData().getLength() !== length) throw new Error("Unsupported Muesli order datum.");
  return Array.from({ length }, (_, index) => con.getData().get(index));
}
function bytes(data: Core.PlutusData) {
  const value = data.asBoundedBytes();
  if (!value) throw new Error("Invalid Muesli order bytes.");
  return Core.toHex(value);
}
function integer(data: Core.PlutusData) {
  const value = data.asInteger();
  if (value === undefined || value < 0n || value > MAX_OUTPUT) throw new Error("Invalid Muesli order amount.");
  return value;
}
export function muesliAsset(unit: string) {
  if (unit === "lovelace") return ["", ""] as const;
  if (!/^[a-f0-9]{56}(?:[a-f0-9]{2}){0,32}$/.test(unit)) throw new Error("Enter lovelace or a policy ID followed by a hexadecimal asset name.");
  return [unit.slice(0, 56), unit.slice(56)] as const;
}
export function validateMuesliTerms(terms: MuesliTerms) {
  muesliAsset(terms.sell); muesliAsset(terms.buy);
  if (terms.sell === terms.buy) throw new Error("Choose two different assets.");
  if (terms.sellAmount <= 0n || terms.buyAmount <= 0n || terms.sellAmount > MAX_OUTPUT || terms.buyAmount > MAX_OUTPUT || (terms.sell === "lovelace" && terms.sellAmount > MAX_OUTPUT - MUESLI_ATTACHED_ADA)) throw new Error("Order amounts must fit a transaction output.");
}
export function muesliDatum(address: Core.Address, terms: MuesliTerms) {
  validateMuesliTerms(terms);
  const { paymentPart, delegationPart } = address.getProps();
  if (address.getNetworkId() !== 1 || paymentPart?.type !== Core.CredentialType.KeyHash || delegationPart?.type !== Core.CredentialType.KeyHash || !address.asBase()) throw new Error("Connect a Mainnet base address with payment and stake signing keys.");
  const [buyPolicy, buyName] = muesliAsset(terms.buy), [sellPolicy, sellName] = muesliAsset(terms.sell);
  const owner = pd.con(0, [pd.con(0, [pd.bytes(String(paymentPart.hash))]), pd.con(0, [pd.con(0, [pd.con(0, [pd.bytes(String(delegationPart.hash))])])])]);
  return pd.con(0, [pd.con(0, [owner, pd.bytes(buyPolicy), pd.bytes(buyName), pd.bytes(sellPolicy), pd.bytes(sellName), pd.int(terms.buyAmount), pd.con(terms.allowPartial ? 1 : 0), pd.int(MUESLI_ATTACHED_ADA)])]);
}
export function decodeMuesliOrder(row: MuesliRow, datum: Core.PlutusData, utxo?: Core.TransactionUnspentOutput): MuesliOrder {
  if (row.address !== MUESLI_ORDER_ADDRESS || !/^[a-f0-9]{64}$/.test(row.tx_hash) || !Number.isSafeInteger(row.output_index) || row.output_index < 0 || row.output_index > 0xffffffff || row.data_hash !== String(datum.hash())) throw new Error("Invalid Muesli order output or datum hash.");
  const [inner] = fields(datum, 0n, 1), [owner, bp, bn, sp, sn, target, partial, deposit] = fields(inner, 0n, 8);
  const [payment, stakeOption] = fields(owner, 0n, 2);
  const [paymentHash] = fields(payment, 0n, 1);
  const [stakingCredential] = fields(stakeOption, 0n, 1);
  const [stakingHash] = fields(stakingCredential, 0n, 1);
  const [stakeHash] = fields(stakingHash, 0n, 1);
  if (bytes(paymentHash).length !== 56 || bytes(stakeHash).length !== 56) throw new Error("Unsupported Muesli owner address.");
  const buyPolicy = bytes(bp), buyName = bytes(bn), sellPolicy = bytes(sp), sellName = bytes(sn);
  const buy = buyPolicy ? buyPolicy + buyName : "lovelace", sell = sellPolicy ? sellPolicy + sellName : "lovelace";
  muesliAsset(buy); muesliAsset(sell);
  if (sell === buy) throw new Error("Invalid Muesli order pair.");
  const allow = partial.asConstrPlutusData();
  if (!allow || (allow.getAlternative() !== 0n && allow.getAlternative() !== 1n) || allow.getData().getLength()) throw new Error("Unsupported Muesli partial-fill flag.");
  const attachedAda = integer(deposit), buyAmount = integer(target);
  if (!attachedAda || !buyAmount) throw new Error("Invalid Muesli order terms.");
  const quantities = new Map<string, bigint>();
  for (const item of row.amount) {
    if ((item.unit !== "lovelace" && !/^[a-f0-9]{56}(?:[a-f0-9]{2}){0,32}$/.test(item.unit)) || !/^\d+$/.test(item.quantity) || quantities.has(item.unit)) throw new Error("Invalid Muesli output value.");
    quantities.set(item.unit, BigInt(item.quantity));
  }
  const coin = quantities.get("lovelace") ?? 0n;
  if (coin < attachedAda) throw new Error("Muesli order deposit exceeds its output value.");
  const remaining = sell === "lovelace" ? coin - attachedAda : quantities.get(sell) ?? 0n;
  const received = buy === "lovelace" ? coin - attachedAda : quantities.get(buy) ?? 0n;
  if (!remaining) throw new Error("Muesli order has no offered asset remaining.");
  return { point: `${row.tx_hash}#${row.output_index}`, ownerKey: bytes(paymentHash), sell, buy, remaining, received, buyAmount, attachedAda, allowPartial: allow.getAlternative() === 1n, datum, utxo };
}
