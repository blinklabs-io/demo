import { Core } from "@blaze-cardano/sdk";
import { pd } from "../kernel/actions";

// Applied Mainnet deployment from FluidTokens' Aquarium contract registry.
export const AQUARIUM_TANK_HASH = "f9724c47299e745cb4f50f9d36cbbadcdf87e015a9d99d927dc4e866";
export const AQUARIUM_TANK_ADDRESS = "addr1w8uhynz89x08gh95758e6dkthtwdlplqzk5an8vj0hzwsesq3894w";
const MAX_OUTPUT = 18_446_744_073_709_551_615n;
export type AquariumTerms = { liquidity: bigint; token: string; tokenPerAda: bigint };
export type AquariumRow = { address: string; tx_hash: string; output_index: number; inline_datum: string | null; data_hash?: string | null; amount: { unit: string; quantity: string }[] };
export type AquariumToken = { unit: string; amount: bigint; divider: bigint; oracle: boolean };
export type AquariumTank = { point: string; owner: Core.Address; liquidity: bigint; assets: { unit: string; quantity: bigint }[]; allowed: AquariumToken[]; whitelist: Core.Address[]; executionTime: bigint; scheduled: AquariumToken; reward: AquariumToken; datum: Core.PlutusData; utxo?: Core.TransactionUnspentOutput };

function fields(data: Core.PlutusData, tag: bigint, length: number) {
  const con = data.asConstrPlutusData();
  if (!con || con.getAlternative() !== tag || con.getData().getLength() !== length) throw new Error("Unsupported Aquarium tank datum.");
  return Array.from({ length }, (_, index) => con.getData().get(index));
}
function bytes(data: Core.PlutusData) {
  const raw = data.asBoundedBytes();
  if (!raw) throw new Error("Invalid Aquarium datum bytes.");
  return Core.toHex(raw);
}
function integer(data: Core.PlutusData) {
  const value = data.asInteger();
  if (value === undefined || value < 0n || value > MAX_OUTPUT) throw new Error("Invalid Aquarium datum number.");
  return value;
}
function list(data: Core.PlutusData, maximum: number) {
  const values = data.asList();
  if (!values || values.getLength() > maximum) throw new Error("Unsupported Aquarium datum list.");
  return Array.from({ length: values.getLength() }, (_, index) => values.get(index));
}
function credential(data: Core.PlutusData) {
  const con = data.asConstrPlutusData();
  if (!con || (con.getAlternative() !== 0n && con.getAlternative() !== 1n)) throw new Error("Unsupported Aquarium address credential.");
  const [hash] = fields(data, con.getAlternative(), 1), value = bytes(hash);
  if (value.length !== 56) throw new Error("Invalid Aquarium credential hash.");
  return Core.Credential.fromCore({ type: Number(con.getAlternative()), hash: Core.Hash28ByteBase16(value) });
}
export function decodeAquariumAddress(data: Core.PlutusData) {
  const [payment, stake] = fields(data, 0n, 2), paymentCredential = credential(payment);
  if (stake.asConstrPlutusData()?.getAlternative() === 1n) { fields(stake, 1n, 0); return Core.addressFromCredential(1, paymentCredential); }
  const [staking] = fields(stake, 0n, 1), [stakingCredential] = fields(staking, 0n, 1);
  return Core.addressFromCredentials(1, paymentCredential, credential(stakingCredential));
}
export function encodeAquariumAddress(address: Core.Address) {
  const { paymentPart, delegationPart } = address.getProps();
  if (address.getNetworkId() !== 1 || !paymentPart || (!address.asBase() && !address.asEnterprise())) throw new Error("Use a Mainnet base or enterprise payment address.");
  const cred = (part: Parameters<typeof Core.Credential.fromCore>[0]) => pd.con(part.type, [pd.bytes(String(part.hash))]);
  const stake = delegationPart ? pd.con(0, [pd.con(0, [cred(delegationPart)])]) : pd.con(1);
  return pd.con(0, [cred(paymentPart), stake]);
}
function token(data: Core.PlutusData): AquariumToken {
  const [policy, name, amount, divider, oracle] = fields(data, 0n, 5), p = bytes(policy), n = bytes(name);
  if ((p && p.length !== 56) || (!p && n) || n.length > 64) throw new Error("Invalid Aquarium token.");
  const tag = oracle.asConstrPlutusData()?.getAlternative();
  if (tag === 1n) fields(oracle, 1n, 0);
  else if (tag === 0n) {
    const [asset] = fields(oracle, 0n, 1), [oraclePolicy, oracleName] = fields(asset, 0n, 2);
    if (bytes(oraclePolicy).length !== 56 || bytes(oracleName).length > 64) throw new Error("Invalid Aquarium oracle asset.");
  }
  else throw new Error("Unsupported Aquarium oracle option.");
  const d = integer(divider);
  if (!d) throw new Error("Invalid Aquarium token divider.");
  return { unit: p ? p + n : "lovelace", amount: integer(amount), divider: d, oracle: tag === 0n };
}
function zeroToken() { return pd.con(0, [pd.bytes(""), pd.bytes(""), pd.int(0n), pd.int(1n), pd.con(1)]); }
export function validateAquariumTerms(terms: AquariumTerms) {
  if (terms.liquidity <= 0n || terms.liquidity > MAX_OUTPUT || terms.tokenPerAda <= 0n || terms.tokenPerAda > MAX_OUTPUT || !/^[a-f0-9]{56}(?:[a-f0-9]{2}){0,32}$/.test(terms.token)) throw new Error("Enter positive ADA liquidity, a native-token policy and name, and a positive rate in token base units per ADA.");
}
export function aquariumDatum(owner: Core.Address, terms: AquariumTerms) {
  validateAquariumTerms(terms);
  if (owner.getNetworkId() !== 1 || owner.getProps().paymentPart?.type !== Core.CredentialType.KeyHash) throw new Error("Connect a Mainnet wallet with a payment signing key.");
  const accepted = pd.con(0, [pd.bytes(terms.token.slice(0, 56)), pd.bytes(terms.token.slice(56)), pd.int(terms.tokenPerAda), pd.int(1_000_000n), pd.con(1)]);
  return pd.con(0, [pd.list([accepted]), encodeAquariumAddress(owner), pd.list([]), pd.int(0n), encodeAquariumAddress(owner), zeroToken(), zeroToken()]);
}
export function decodeAquariumTank(row: AquariumRow, utxo?: Core.TransactionUnspentOutput): AquariumTank {
  if (row.address !== AQUARIUM_TANK_ADDRESS || !/^[a-f0-9]{64}$/.test(row.tx_hash) || !Number.isSafeInteger(row.output_index) || row.output_index < 0 || row.output_index > 0xffffffff || !row.inline_datum || !/^(?:[a-f0-9]{2}){1,32768}$/.test(row.inline_datum)) throw new Error("Invalid Aquarium tank output.");
  const datum = Core.PlutusData.fromCbor(Core.HexBlob(row.inline_datum));
  if (row.data_hash && row.data_hash !== String(datum.hash())) throw new Error("Aquarium tank datum hash does not match its output.");
  const [allowed, owner, whitelist, execution, destination, scheduled, reward] = fields(datum, 0n, 7);
  const addresses = list(whitelist, 20).map(decodeAquariumAddress);
  const decodedOwner = decodeAquariumAddress(owner);
  decodeAquariumAddress(destination);
  const tokens = list(allowed, 20).map(token), scheduledToken = token(scheduled), rewardToken = token(reward);
  if (!Array.isArray(row.amount) || !row.amount.length || row.amount.length > 100 || row.amount[0].unit !== "lovelace" || row.amount.some(item => (item.unit !== "lovelace" && !/^[a-f0-9]{56}(?:[a-f0-9]{2}){0,32}$/.test(item.unit)) || !/^\d+$/.test(item.quantity)) || new Set(row.amount.map(item => item.unit)).size !== row.amount.length) throw new Error("Unsupported Aquarium tank value.");
  const liquidity = BigInt(row.amount[0].quantity), assets = row.amount.slice(1).map(item => ({ unit: item.unit, quantity: BigInt(item.quantity) }));
  if (liquidity <= 0n || liquidity > MAX_OUTPUT) throw new Error("Invalid Aquarium tank liquidity.");
  if (assets.some(asset => asset.quantity <= 0n || asset.quantity > MAX_OUTPUT)) throw new Error("Invalid Aquarium tank token amount.");
  return { point: `${row.tx_hash}#${row.output_index}`, owner: decodedOwner, liquidity, assets, allowed: tokens, whitelist: addresses, executionTime: integer(execution), scheduled: scheduledToken, reward: rewardToken, datum, utxo };
}
