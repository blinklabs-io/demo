import { Core, calculateMinAda } from "@blaze-cardano/sdk";
import type { Cip30WalletApi } from "../dingo/cip30";
import { getBlaze } from "../dingo/blaze";
import { blockfrostFetch } from "../dingo/blockfrost";
import { assertSignedWithKey } from "../dingo/signatureWitness";
import { assertTransactionNetwork, assertWalletSession } from "../dingo/walletSession";
import { pd } from "../kernel/actions";
import { MUESLI_ATTACHED_ADA, MUESLI_ORDER_ADDRESS, MUESLI_ORDER_HASH, muesliDatum, validateMuesliTerms, type MuesliTerms } from "./data";
import { assertMuesliMainnet, readMuesliOrder } from "./read";

export type MuesliAction = { kind: "create"; terms: MuesliTerms } | { kind: "cancel"; point: string };
async function identity(api: Cip30WalletApi, guard: () => void) {
  await assertWalletSession(api, guard);
  const address = Core.Address.fromBytes(Core.HexBlob(await api.getChangeAddress())); guard();
  const payment = address.getProps().paymentPart;
  if (address.getNetworkId() !== 1 || payment?.type !== Core.CredentialType.KeyHash || !address.asBase()) throw new Error("Connect a Mainnet base wallet with a payment signing key.");
  return { address, key: String(payment.hash) };
}
async function slot(guard: () => void) {
  const tip = await blockfrostFetch<{ slot: number }>("/api/v0/blocks/latest"); guard();
  if (!Number.isSafeInteger(tip.slot) || tip.slot < 0 || tip.slot > Number.MAX_SAFE_INTEGER - 600) throw new Error("Dingo returned invalid Mainnet timing.");
  return tip.slot;
}
export async function prepareMuesliAction(api: Cip30WalletApi, action: MuesliAction, guard: () => void) {
  if (action.kind === "create") validateMuesliTerms(action.terms);
  await assertMuesliMainnet();
  const owner = await identity(api, guard), { blaze } = await getBlaze(api); guard();
  const target = Core.Address.fromBech32(MUESLI_ORDER_ADDRESS);
  const builder = blaze.newTransaction();
  let expected: Core.TransactionOutput | undefined;
  let contract: Core.TransactionUnspentOutput | undefined;
  let signer = owner.key;
  if (action.kind === "create") {
    const datum = muesliDatum(owner.address, action.terms);
    const token = action.terms.sell === "lovelace" ? undefined : new Map([[Core.AssetId(action.terms.sell), action.terms.sellAmount]]);
    const coin = MUESLI_ATTACHED_ADA + (action.terms.sell === "lovelace" ? action.terms.sellAmount : 0n);
    const value = new Core.Value(coin, token);
    expected = new Core.TransactionOutput(target, value);
    expected.setDatum(Core.Datum.newDataHash(datum.hash()));
    if (coin < calculateMinAda(expected, blaze.params.coinsPerUtxoByte)) throw new Error("Muesli order needs more ADA for its output minimum.");
    builder.lockAssets(target, value, Core.Datum.newDataHash(datum.hash())).provideDatum(datum);
  } else {
    const order = await readMuesliOrder(action.point); guard();
    const addresses = [owner.address.toBytes(), ...await api.getUsedAddresses(), ...await api.getUnusedAddresses()]; guard();
    const keys = addresses.map(hex => {
      const address = Core.Address.fromBytes(Core.HexBlob(hex)), payment = address.getProps().paymentPart;
      if (address.getNetworkId() !== 1 || payment?.type !== Core.CredentialType.KeyHash) throw new Error("Wallet returned an address outside the Mainnet payment account.");
      return String(payment.hash);
    });
    if (!keys.includes(order.ownerKey) || !order.utxo) throw new Error("This wallet does not own the Muesli cancellation key.");
    signer = order.ownerKey;
    contract = order.utxo;
    const response = await blockfrostFetch<{ cbor: string }>(`/api/v0/scripts/${MUESLI_ORDER_HASH}/cbor`); guard();
    if (!/^(?:[a-f0-9]{2}){1,32768}$/.test(response.cbor)) throw new Error("Dingo returned invalid Muesli script CBOR.");
    const script = Core.Script.newPlutusV2Script(new Core.PlutusV2Script(Core.HexBlob(response.cbor)));
    if (script.hash() !== MUESLI_ORDER_HASH) throw new Error("Dingo returned the wrong Muesli script.");
    builder.addInput(order.utxo, pd.con(0)).provideDatum(order.datum).provideScript(script);
  }
  const validUntil = (await slot(guard)) + 600;
  const tx = await builder.addRequiredSigner(Core.Ed25519KeyHashHex(signer)).setValidUntil(Core.Slot(validUntil)).complete(); guard();
  const outputs = tx.body().outputs();
  if (!tx.isValid() || (expected && outputs.filter(output => output.address().toBytes() === target.toBytes()).length !== 1) || (expected && !outputs.some(output => output.toCbor() === expected.toCbor())) || (!expected && outputs.some(output => output.address().toBytes() !== owner.address.toBytes())) || (tx.body().collateralReturn() && tx.body().collateralReturn()!.address().toBytes() !== owner.address.toBytes())) throw new Error("The built Muesli transaction differs from the reviewed outputs.");
  const funding = await assertTransactionNetwork(tx, guard, blaze.provider);
  const keys = [...new Set([signer, ...funding.flatMap(utxo => { const key = utxo.output().address().getProps().paymentPart; return key?.type === Core.CredentialType.KeyHash ? [String(key.hash)] : []; })])];
  const snapshot = [...new Map([...funding, ...(contract ? [contract] : [])].map(utxo => [utxo.input().toCbor(), utxo.toCbor()])).values()];
  return { tx, blaze, action, owner: owner.address.toBytes(), validUntil, keys, snapshot, body: tx.body().toCbor(), auxiliary: tx.auxiliaryData()?.toCbor(), expected };
}
export type MuesliDraft = Awaited<ReturnType<typeof prepareMuesliAction>>;
export async function submitMuesliAction(api: Cip30WalletApi, draft: MuesliDraft, guard: () => void) {
  const current = async () => {
    await assertMuesliMainnet();
    if ((await identity(api, guard)).address.toBytes() !== draft.owner) throw new Error("Wallet account changed. Review a new Muesli transaction.");
    if ((await slot(guard)) >= draft.validUntil) throw new Error("Muesli draft expired. Review a new transaction.");
    const original = draft.snapshot.map(cbor => Core.TransactionUnspentOutput.fromCbor(cbor));
    const actual = await draft.blaze.provider.resolveUnspentOutputs(original.map(utxo => utxo.input())); guard();
    if (actual.length !== original.length || original.some(expected => !actual.some(utxo => utxo.toCbor() === expected.toCbor()))) throw new Error("Muesli funding or order input changed or was spent.");
  };
  await current();
  if (!draft.tx.isValid() || draft.tx.body().toCbor() !== draft.body || draft.tx.auxiliaryData()?.toCbor() !== draft.auxiliary) throw new Error("The reviewed Muesli transaction changed.");
  const signed = await draft.blaze.signTransaction(Core.Transaction.fromCbor(draft.tx.toCbor()));
  await current();
  if (!signed.isValid() || signed.body().toCbor() !== draft.body || signed.auxiliaryData()?.toCbor() !== draft.auxiliary) throw new Error("Wallet changed the reviewed Muesli transaction.");
  for (const key of draft.keys) assertSignedWithKey(signed, key, "Wallet did not sign every Muesli funding key.");
  await assertTransactionNetwork(signed, guard, draft.blaze.provider);
  return String(await draft.blaze.provider.postTransactionToChain(signed, guard));
}
