import { Core } from "@blaze-cardano/sdk";
import { pd } from "../kernel/actions";

export const SNEK_POOL_ADDRESS = "addr1xxg94wrfjcdsjncmsxtj0r87zk69e0jfl28n934sznu95tdj764lvrxdayh2ux30fl0ktuh27csgmpevdu89jlxppvrs2993lw";
export const SNEK_POOL_HASH = "905ab869961b094f1b8197278cfe15b45cbe49fa8f32c6b014f85a2d";
export const SNEK_ORDER_HASH = "d9143ac63473b17a215d1b7484dfb6ac6b4a0005beb0e26a6ca02c96";
export const SNEK_ORDER_REF = "e2ed9e953ebf98ca701fc93588d73cb9769f87b9d13712474f566a0743963e8b#0";
export const SNEK_POOL_NFT_POLICY = "63f947b8d9535bc4e4ce6919e3dc056547e8d30ada12f29aa5f826b8";
export const SNEK_EXECUTOR = "e865941988edcca559268b57b7ee939974fd42fd26c7e1acd7a50678";
export const SNEK_EXECUTOR_FEE = 1_500_000n;
export const SNEK_RETURN_ADA = 1_100_000n;
export const SNEK_SELL_ESCROW = SNEK_EXECUTOR_FEE + SNEK_RETURN_ADA;
const MAX_QUANTITY = 18_446_744_073_709_551_615n;

export type SnekRow = { address: string; tx_hash: string; output_index: number; amount: { unit: string; quantity: string }[]; data_hash: string | null; inline_datum: string | null };
export type SnekPool = { point: string; token: string; remaining: bigint; reserves: bigint; datum: Core.PlutusData; utxo?: Core.TransactionUnspentOutput };
export type SnekOrder = { point: string; token: string; kind: "buy" | "sell"; amount: bigint; minimum: bigint; ownerKey: string; ownerStake: string; deadline: bigint; address: string; value: Core.Value; datum: Core.PlutusData; utxo?: Core.TransactionUnspentOutput };
export type SnekTerms = { kind: "buy" | "sell"; token: string; amount: bigint; minimum: bigint; poolPoint: string };

function fields(data: Core.PlutusData, count: number) {
  const value = data.asConstrPlutusData();
  if (!value || value.getAlternative() !== 0n || value.getData().getLength() !== count) throw new Error("Unsupported Snek.fun datum.");
  return Array.from({ length: count }, (_, index) => value.getData().get(index));
}
function bytes(data: Core.PlutusData) {
  const value = data.asBoundedBytes();
  if (!value) throw new Error("Invalid Snek.fun datum bytes.");
  return Core.toHex(value);
}
function integer(data: Core.PlutusData) {
  const value = data.asInteger();
  if (value === undefined || value < 0n || value > MAX_QUANTITY) throw new Error("Invalid Snek.fun datum integer.");
  return value;
}
function asset(data: Core.PlutusData) {
  const [policy, name] = fields(data, 2).map(bytes);
  if (!policy && !name) return "lovelace";
  const unit = policy + name;
  if (!/^[a-f0-9]{56}(?:[a-f0-9]{2}){0,32}$/.test(unit)) throw new Error("Invalid Snek.fun asset.");
  return unit;
}
function values(row: SnekRow) {
  const seen = new Map<string, bigint>();
  for (const item of row.amount) {
    if (!/^(?:lovelace|[a-f0-9]{56}(?:[a-f0-9]{2}){0,32})$/.test(item.unit) || !/^\d+$/.test(item.quantity) || seen.has(item.unit)) throw new Error("Invalid Snek.fun output value.");
    seen.set(item.unit, BigInt(item.quantity));
  }
  return seen;
}
function checkedDatum(row: SnekRow) {
  if (!/^[a-f0-9]{64}$/.test(row.tx_hash) || !Number.isSafeInteger(row.output_index) || row.output_index < 0 || row.output_index > 0xffffffff || !row.inline_datum || !/^(?:[a-f0-9]{2}){1,32768}$/.test(row.inline_datum)) throw new Error("Invalid Snek.fun output reference or inline datum.");
  const datum = Core.PlutusData.fromCbor(Core.HexBlob(row.inline_datum));
  if (row.data_hash !== String(datum.hash())) throw new Error("Snek.fun datum hash does not match Dingo's output.");
  return datum;
}
export function decodeSnekPool(row: SnekRow, utxo?: Core.TransactionUnspentOutput): SnekPool {
  if (row.address !== SNEK_POOL_ADDRESS) throw new Error("Output is outside the Snek.fun pool address.");
  const datum = checkedDatum(row), [nft, quote, base, a, b, executor] = fields(datum, 9);
  const nftUnit = asset(nft), token = asset(base), value = values(row);
  if (nftUnit.slice(0, 56) !== SNEK_POOL_NFT_POLICY || token === "lovelace" || asset(quote) !== "lovelace" || integer(a) !== 122_525_779_519n || integer(b) !== 2_545_182n || bytes(executor) !== SNEK_EXECUTOR || value.get(nftUnit) !== 1n || !value.get(token)) throw new Error("Unsupported Snek.fun bonding-curve pool.");
  return { point: `${row.tx_hash}#${row.output_index}`, token, remaining: value.get(token)!, reserves: value.get("lovelace") ?? 0n, datum, utxo };
}
export function snekOrderAddress(owner: Core.Address) {
  const stake = owner.getProps().delegationPart;
  if (owner.getNetworkId() !== 1 || stake?.type !== Core.CredentialType.KeyHash || !owner.asBase()) throw new Error("Snek.fun orders require a Mainnet base address with a stake key.");
  return Core.Cardano.BaseAddress.fromCredentials(1, { type: Core.CredentialType.ScriptHash, hash: Core.Hash28ByteBase16(SNEK_ORDER_HASH) }, stake).toAddress();
}
export function validateSnekTerms(terms: SnekTerms) {
  if (!/^[a-f0-9]{56}(?:[a-f0-9]{2}){0,32}$/.test(terms.token) || !/^[a-f0-9]{64}#(?:0|[1-9]\d{0,9})$/.test(terms.poolPoint)) throw new Error("Select a live Snek.fun pool.");
  if (terms.amount <= 0n || terms.amount > MAX_QUANTITY - SNEK_SELL_ESCROW || terms.minimum <= 0n || terms.minimum > MAX_QUANTITY || (terms.kind === "buy" && terms.amount < 1_000_000n)) throw new Error("Buy at least 1 ADA and enter a positive minimum output, or enter positive token and ADA amounts.");
}
export function snekOrderDatum(owner: Core.Address, terms: SnekTerms, deadline: bigint) {
  validateSnekTerms(terms);
  const payment = owner.getProps().paymentPart, stake = owner.getProps().delegationPart;
  if (owner.getNetworkId() !== 1 || payment?.type !== Core.CredentialType.KeyHash || stake?.type !== Core.CredentialType.KeyHash || !owner.asBase()) throw new Error("Connect a Mainnet base wallet with payment and stake signing keys.");
  const assetData = (unit: string) => pd.con(0, [pd.bytes(unit === "lovelace" ? "" : unit.slice(0, 56)), pd.bytes(unit === "lovelace" ? "" : unit.slice(56))]);
  return pd.con(0, [pd.bytes("01"), pd.con(0, [pd.con(0, [pd.bytes(String(payment.hash))]), pd.con(0, [pd.con(0, [pd.con(0, [pd.bytes(String(stake.hash))])])])]), assetData(terms.kind === "buy" ? "lovelace" : terms.token), assetData(terms.kind === "buy" ? terms.token : "lovelace"), pd.con(0, [pd.int(terms.minimum), pd.int(terms.amount)]), pd.int(SNEK_RETURN_ADA), pd.int(SNEK_EXECUTOR_FEE), pd.bytes(SNEK_EXECUTOR), pd.int(deadline), pd.bytes(String(payment.hash))]);
}
export function decodeSnekOrder(row: SnekRow, utxo?: Core.TransactionUnspentOutput): SnekOrder {
  const address = Core.Address.fromString(row.address), payment = address?.getProps().paymentPart, stake = address?.getProps().delegationPart;
  if (!address || address.getNetworkId() !== 1 || payment?.type !== Core.CredentialType.ScriptHash || String(payment.hash) !== SNEK_ORDER_HASH || stake?.type !== Core.CredentialType.KeyHash) throw new Error("Output is outside a Snek.fun order address.");
  const datum = checkedDatum(row), [marker, owner, input, output, amount, minAda, fee, executor, expires, ownerKey] = fields(datum, 10);
  const [ownerPayment, ownerStake] = fields(owner, 2), [key] = fields(ownerPayment, 1), [stakeInline] = fields(ownerStake, 1), [stakeCredential] = fields(stakeInline, 1), [stakeKey] = fields(stakeCredential, 1);
  const keyHex = bytes(key), stakeHex = bytes(stakeKey), inputUnit = asset(input), outputUnit = asset(output), [minimum, quantity] = fields(amount, 2);
  const kind = inputUnit === "lovelace" && outputUnit !== "lovelace" ? "buy" : outputUnit === "lovelace" && inputUnit !== "lovelace" ? "sell" : undefined;
  const value = values(row), amountValue = integer(quantity), minimumValue = integer(minimum), returnAda = integer(minAda), executorFee = integer(fee);
  if (bytes(executor).length !== 56) throw new Error("Unsupported Snek.fun executor.");
  if (bytes(marker) !== "01" || !kind || amountValue === 0n || !minimumValue || bytes(ownerKey) !== keyHex || keyHex.length !== 56 || stakeHex !== String(stake.hash)) throw new Error("Unsupported Snek.fun order terms.");
  if ((kind === "buy" && (value.get("lovelace") ?? 0n) !== amountValue + returnAda + executorFee) || (kind === "sell" && ((value.get(inputUnit) ?? 0n) !== amountValue || (value.get("lovelace") ?? 0n) !== returnAda + executorFee))) throw new Error("Snek.fun escrow differs from its order datum.");
  const assets = new Map<Core.AssetId, bigint>();
  for (const [unit, quantity] of value) if (unit !== "lovelace") assets.set(Core.AssetId(unit), quantity);
  return { point: `${row.tx_hash}#${row.output_index}`, token: kind === "buy" ? outputUnit : inputUnit, kind, amount: amountValue, minimum: minimumValue, ownerKey: keyHex, ownerStake: stakeHex, deadline: integer(expires), address: row.address, value: new Core.Value(value.get("lovelace") ?? 0n, assets.size ? assets : undefined), datum, utxo };
}
