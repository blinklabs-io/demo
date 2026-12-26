import { Core, calculateMinAda } from "@blaze-cardano/sdk";
import type { Cip30WalletApi } from "../dingo/cip30";
import { getBlaze } from "../dingo/blaze";
import { blockfrostFetch } from "../dingo/blockfrost";
import { assertSignedWithKey } from "../dingo/signatureWitness";
import { assertTransactionNetwork, assertWalletSession } from "../dingo/walletSession";
import { walletOutputs } from "../tools/transactions";
import { pd } from "../kernel/actions";
import { AQUARIUM_TANK_ADDRESS, AQUARIUM_TANK_HASH, aquariumDatum, validateAquariumTerms, type AquariumTerms } from "./data";
import { assertAquariumMainnet, readAquariumTank } from "./read";

export type AquariumAction = { kind: "create"; terms: AquariumTerms } | { kind: "withdraw"; point: string };
async function identity(api: Cip30WalletApi, guard: () => void) {
  await assertWalletSession(api, guard);
  const address = Core.Address.fromBytes(Core.HexBlob(await api.getChangeAddress())); guard();
  const payment = address.getProps().paymentPart;
  if (address.getNetworkId() !== 1 || payment?.type !== Core.CredentialType.KeyHash) throw new Error("Connect a Mainnet wallet with a payment signing key.");
  return { address, key: String(payment.hash) };
}
async function slot(guard: () => void) {
  const tip = await blockfrostFetch<{ slot: number }>("/api/v0/blocks/latest"); guard();
  if (!Number.isSafeInteger(tip.slot) || tip.slot < 0 || tip.slot > Number.MAX_SAFE_INTEGER - 600) throw new Error("Dingo returned invalid Mainnet timing.");
  return tip.slot;
}
export async function prepareAquariumAction(api: Cip30WalletApi, action: AquariumAction, guard: () => void) {
  if (action.kind === "create") validateAquariumTerms(action.terms);
  await assertAquariumMainnet();
  const account = await identity(api, guard), { blaze } = await getBlaze(api); guard();
  const target = Core.Address.fromBech32(AQUARIUM_TANK_ADDRESS);
  const builder = blaze.newTransaction();
  let expected: Core.TransactionOutput | undefined, tankInput: Core.TransactionUnspentOutput | undefined, ownerInput: Core.TransactionUnspentOutput | undefined;
  let signer = account.key;
  if (action.kind === "create") {
    const datum = aquariumDatum(account.address, action.terms), value = new Core.Value(action.terms.liquidity);
    expected = new Core.TransactionOutput(target, value);
    expected.setDatum(Core.Datum.newInlineData(datum));
    if (value.coin() < calculateMinAda(expected, blaze.params.coinsPerUtxoByte)) throw new Error("Increase the ADA liquidity to meet the Aquarium output minimum.");
    builder.lockAssets(target, value, Core.Datum.newInlineData(datum));
  } else {
    const tank = await readAquariumTank(action.point); guard();
    if (!tank.utxo) throw new Error("Aquarium tank is unavailable.");
    const payment = tank.owner.getProps().paymentPart;
    if (payment?.type !== Core.CredentialType.KeyHash) throw new Error("This tank needs a script-owned withdrawal flow.");
    signer = String(payment.hash);
    const owned = await walletOutputs(api); guard();
    ownerInput = owned.find(utxo => utxo.output().address().toBytes() === tank.owner.toBytes());
    if (!ownerInput) throw new Error("This wallet needs an unspent output at the tank owner's exact address to authorize withdrawal.");
    tankInput = tank.utxo;
    const response = await blockfrostFetch<{ cbor: string }>(`/api/v0/scripts/${AQUARIUM_TANK_HASH}/cbor`); guard();
    if (!/^(?:[a-f0-9]{2}){1,32768}$/.test(response.cbor)) throw new Error("Dingo returned invalid Aquarium script CBOR.");
    const script = Core.Script.newPlutusV3Script(new Core.PlutusV3Script(Core.HexBlob(response.cbor)));
    if (script.hash() !== AQUARIUM_TANK_HASH) throw new Error("Dingo returned the wrong Aquarium tank script.");
    builder.addInput(ownerInput).addInput(tank.utxo, pd.con(2)).provideScript(script);
  }
  const validUntil = (await slot(guard)) + 600;
  const tx = await builder.addRequiredSigner(Core.Ed25519KeyHashHex(signer)).setValidUntil(Core.Slot(validUntil)).complete(); guard();
  const outputs = tx.body().outputs();
  if (!tx.isValid() || (expected && outputs.filter(output => output.address().toBytes() === target.toBytes()).length !== 1) || (expected && !outputs.some(output => output.toCbor() === expected.toCbor())) || outputs.some(output => output.address().toBytes() !== account.address.toBytes() && (!expected || output.toCbor() !== expected.toCbor())) || (tx.body().collateralReturn() && tx.body().collateralReturn()!.address().toBytes() !== account.address.toBytes())) throw new Error("The built Aquarium transaction differs from the reviewed outputs.");
  if (ownerInput && !tx.body().inputs().values().some(input => input.toCbor() === ownerInput!.input().toCbor())) throw new Error("Aquarium withdrawal omitted its owner input.");
  const funding = await assertTransactionNetwork(tx, guard, blaze.provider);
  const keys = [...new Set([signer, ...funding.flatMap(utxo => { const key = utxo.output().address().getProps().paymentPart; return key?.type === Core.CredentialType.KeyHash ? [String(key.hash)] : []; })])];
  const snapshot = [...new Map([...funding, ...(tankInput ? [tankInput] : [])].map(utxo => [utxo.input().toCbor(), utxo.toCbor()])).values()];
  return { tx, blaze, action, owner: account.address.toBytes(), validUntil, keys, snapshot, body: tx.body().toCbor(), auxiliary: tx.auxiliaryData()?.toCbor(), expected };
}
export type AquariumDraft = Awaited<ReturnType<typeof prepareAquariumAction>>;
export async function submitAquariumAction(api: Cip30WalletApi, draft: AquariumDraft, guard: () => void) {
  const current = async () => {
    await assertAquariumMainnet();
    if ((await identity(api, guard)).address.toBytes() !== draft.owner) throw new Error("Wallet account changed. Review a new Aquarium transaction.");
    if ((await slot(guard)) >= draft.validUntil) throw new Error("Aquarium draft expired. Review a new transaction.");
    const original = draft.snapshot.map(cbor => Core.TransactionUnspentOutput.fromCbor(cbor));
    const actual = await draft.blaze.provider.resolveUnspentOutputs(original.map(utxo => utxo.input())); guard();
    if (actual.length !== original.length || original.some(expected => !actual.some(utxo => utxo.toCbor() === expected.toCbor()))) throw new Error("Aquarium funding or tank input changed or was spent.");
  };
  await current();
  if (!draft.tx.isValid() || draft.tx.body().toCbor() !== draft.body || draft.tx.auxiliaryData()?.toCbor() !== draft.auxiliary) throw new Error("The reviewed Aquarium transaction changed.");
  const signed = await draft.blaze.signTransaction(Core.Transaction.fromCbor(draft.tx.toCbor()));
  await current();
  if (!signed.isValid() || signed.body().toCbor() !== draft.body || signed.auxiliaryData()?.toCbor() !== draft.auxiliary) throw new Error("Wallet changed the reviewed Aquarium transaction.");
  for (const key of draft.keys) assertSignedWithKey(signed, key, "Wallet did not sign every Aquarium funding key.");
  await assertTransactionNetwork(signed, guard, draft.blaze.provider);
  return String(await draft.blaze.provider.postTransactionToChain(signed, guard));
}
