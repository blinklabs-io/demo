import { Core, calculateMinAda } from "@blaze-cardano/sdk";
import type { Cip30WalletApi } from "../dingo/cip30";
import { getBlaze } from "../dingo/blaze";
import { blockfrostFetch } from "../dingo/blockfrost";
import { parseOutpoint } from "../dingo/ownedScriptOutputs";
import { assertSignedWithKey } from "../dingo/signatureWitness";
import { assertTransactionNetwork, assertWalletSession } from "../dingo/walletSession";
import { pd } from "../kernel/actions";
import { SNEK_ORDER_HASH, SNEK_ORDER_REF, SNEK_SELL_ESCROW, snekOrderAddress, snekOrderDatum, validateSnekTerms, type SnekTerms } from "./data";
import { assertSnekMainnet, readSnekOrder, readSnekPool } from "./read";
import { recordSnekSubmission } from "./submission";

export type SnekAction = { kind: "place"; terms: SnekTerms } | { kind: "cancel"; point: string };
export class SnekSubmissionUnknown extends Error {
  readonly hash: string;
  constructor(hash: string) {
    super("Dingo did not confirm submission. This transaction may still reach Mainnet; check its status before creating another order.");
    this.hash = hash;
  }
}
async function identity(api: Cip30WalletApi, guard: () => void) {
  await assertWalletSession(api, guard);
  const address = Core.Address.fromBytes(Core.HexBlob(await api.getChangeAddress())); guard();
  const payment = address.getProps().paymentPart, stake = address.getProps().delegationPart;
  if (address.getNetworkId() !== 1 || payment?.type !== Core.CredentialType.KeyHash || stake?.type !== Core.CredentialType.KeyHash || !address.asBase()) throw new Error("Connect a Mainnet base wallet with payment and stake signing keys.");
  return { address, key: String(payment.hash) };
}
async function timing(guard: () => void) {
  const tip = await blockfrostFetch<{ slot: number }>("/api/v0/blocks/latest"); guard();
  if (!Number.isSafeInteger(tip.slot) || tip.slot < 0 || tip.slot > Number.MAX_SAFE_INTEGER - 600) throw new Error("Dingo returned invalid Mainnet timing.");
  return tip.slot;
}
function sameOutput(a: Core.TransactionOutput, b: Core.TransactionOutput) { return a.toCbor() === b.toCbor(); }
export async function prepareSnekAction(api: Cip30WalletApi, action: SnekAction, guard: () => void) {
  if (action.kind === "place") validateSnekTerms(action.terms);
  await assertSnekMainnet();
  const owner = await identity(api, guard), { blaze } = await getBlaze(api); guard();
  const builder = blaze.newTransaction();
  let expected: Core.TransactionOutput | undefined, contract: Core.TransactionUnspentOutput | undefined, poolSnapshot: string | undefined;
  let signer = owner.key;
  if (action.kind === "place") {
    const pool = await readSnekPool(action.terms.poolPoint); guard();
    if (pool.token !== action.terms.token || !pool.utxo) throw new Error("The selected Snek.fun pool changed. Refresh the pool list.");
    poolSnapshot = pool.utxo.toCbor();
    const datum = snekOrderDatum(owner.address, action.terms, BigInt(Date.now() + 30 * 60_000));
    const target = snekOrderAddress(owner.address), quantity = action.terms.amount;
    const assets = action.terms.kind === "sell" ? new Map([[Core.AssetId(pool.token), quantity]]) : undefined;
    const value = new Core.Value(SNEK_SELL_ESCROW + (action.terms.kind === "buy" ? quantity : 0n), assets);
    expected = new Core.TransactionOutput(target, value);
    expected.setDatum(Core.Datum.newInlineData(datum));
    if (value.coin() < calculateMinAda(expected, blaze.params.coinsPerUtxoByte)) throw new Error("Increase the order amount to meet its output minimum.");
    builder.lockAssets(target, value, Core.Datum.newInlineData(datum));
  } else {
    const order = await readSnekOrder(action.point); guard();
    if (!order.utxo) throw new Error("The Snek.fun order is unavailable.");
    const addresses = [owner.address.toBytes(), ...await api.getUsedAddresses(), ...await api.getUnusedAddresses()]; guard();
    const matches = addresses.some(hex => {
      const address = Core.Address.fromBytes(Core.HexBlob(hex)), payment = address.getProps().paymentPart, stake = address.getProps().delegationPart;
      return address.getNetworkId() === 1 && payment?.type === Core.CredentialType.KeyHash && String(payment.hash) === order.ownerKey && stake?.type === Core.CredentialType.KeyHash && String(stake.hash) === order.ownerStake;
    });
    if (!matches) throw new Error("The connected wallet does not own this Snek.fun order.");
    signer = order.ownerKey;
    const refs = await blaze.provider.resolveUnspentOutputs([parseOutpoint(SNEK_ORDER_REF)]); guard();
    if (refs.length !== 1 || refs[0].input().toCbor() !== parseOutpoint(SNEK_ORDER_REF).toCbor() || refs[0].output().scriptRef()?.hash() !== SNEK_ORDER_HASH) throw new Error("Snek.fun cancellation script reference is unavailable.");
    contract = order.utxo;
    builder.addInput(order.utxo, pd.con(0)).addReferenceInput(refs[0]).payAssets(owner.address, order.value);
  }
  const validFrom = await timing(guard), validUntil = validFrom + 600;
  const tx = await builder.addRequiredSigner(Core.Ed25519KeyHashHex(signer)).setValidFrom(Core.Slot(validFrom)).setValidUntil(Core.Slot(validUntil)).complete(); guard();
  const outputs = tx.body().outputs();
  if (!tx.isValid() || (expected && outputs.filter(output => output.address().toBytes() === expected!.address().toBytes()).length !== 1) || (expected && !outputs.some(output => sameOutput(output, expected!))) || outputs.some(output => output.address().toBytes() !== owner.address.toBytes() && (!expected || !sameOutput(output, expected))) || (tx.body().collateralReturn() && tx.body().collateralReturn()!.address().toBytes() !== owner.address.toBytes())) throw new Error("The built Snek.fun transaction differs from the reviewed outputs.");
  if (contract && !tx.body().inputs().values().some(input => input.toCbor() === contract!.input().toCbor())) throw new Error("Snek.fun cancellation omitted its order input.");
  const funding = await assertTransactionNetwork(tx, guard, blaze.provider);
  const keys = [...new Set([signer, ...funding.flatMap(utxo => { const key = utxo.output().address().getProps().paymentPart; return key?.type === Core.CredentialType.KeyHash ? [String(key.hash)] : []; })])];
  const snapshot = [...new Map([...funding, ...(contract ? [contract] : [])].map(utxo => [utxo.input().toCbor(), utxo.toCbor()])).values()];
  return { tx, blaze, action, owner: owner.address.toBytes(), validUntil, keys, snapshot, poolSnapshot, body: tx.body().toCbor(), auxiliary: tx.auxiliaryData()?.toCbor(), expected };
}
export type SnekDraft = Awaited<ReturnType<typeof prepareSnekAction>>;
export async function submitSnekAction(api: Cip30WalletApi, draft: SnekDraft, guard: () => void) {
  const current = async () => {
    await assertSnekMainnet();
    if ((await identity(api, guard)).address.toBytes() !== draft.owner) throw new Error("Wallet account changed. Review a new Snek.fun transaction.");
    if ((await timing(guard)) >= draft.validUntil) throw new Error("Snek.fun draft expired. Review a new transaction.");
    if (draft.action.kind === "place") {
      const pool = await readSnekPool(draft.action.terms.poolPoint); guard();
      if (pool.utxo?.toCbor() !== draft.poolSnapshot) throw new Error("Snek.fun pool changed. Refresh and review a new order.");
    }
    const original = draft.snapshot.map(cbor => Core.TransactionUnspentOutput.fromCbor(cbor));
    const actual = await draft.blaze.provider.resolveUnspentOutputs(original.map(utxo => utxo.input())); guard();
    if (actual.length !== original.length || original.some(expected => !actual.some(utxo => utxo.toCbor() === expected.toCbor()))) throw new Error("Snek.fun funding or order input changed or was spent.");
  };
  await current();
  if (!draft.tx.isValid() || draft.tx.body().toCbor() !== draft.body || draft.tx.auxiliaryData()?.toCbor() !== draft.auxiliary) throw new Error("The reviewed Snek.fun transaction changed.");
  const signed = await draft.blaze.signTransaction(Core.Transaction.fromCbor(draft.tx.toCbor()));
  await current();
  if (!signed.isValid() || signed.body().toCbor() !== draft.body || signed.auxiliaryData()?.toCbor() !== draft.auxiliary) throw new Error("Wallet changed the reviewed Snek.fun transaction.");
  for (const key of draft.keys) assertSignedWithKey(signed, key, "Wallet did not sign every Snek.fun funding key.");
  await assertTransactionNetwork(signed, guard, draft.blaze.provider);
  let attempted = false;
  try {
    return String(await draft.blaze.provider.postTransactionToChain(signed, guard, () => {
      recordSnekSubmission(Core.Address.fromBytes(Core.HexBlob(draft.owner)).toBech32(), { hash: String(signed.getId()), validUntil: draft.validUntil });
      attempted = true;
    }));
  } catch (cause) {
    if (attempted) throw new SnekSubmissionUnknown(String(signed.getId()));
    throw cause;
  }
}
