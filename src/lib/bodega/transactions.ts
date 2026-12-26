import { Core, calculateMinAda } from "@blaze-cardano/sdk";
import type { Cip30WalletApi } from "../dingo/cip30";
import { getBlaze } from "../dingo/blaze";
import { blockfrostFetch } from "../dingo/blockfrost";
import { DINGO_NETWORK } from "../dingo/config";
import { assertSignedWithKey } from "../dingo/signatureWitness";
import { assertDingoTransactionBackends, assertTransactionNetwork, assertWalletSession } from "../dingo/walletSession";
import { pd } from "../kernel/actions";
import { bodegaQuote, readBodegaMarketAt, readBodegaWinner, type BodegaMarket } from "./read";

const BATCHER_FEE = 700000n;
const POSITION_FEE = 200n;
const MAX_QUANTITY = 9223372036854775807n;
export type BodegaAction = { kind: "buy" | "sell" | "claim"; key: string; infoPoint: string; predictionPoint: string; outcome: 0 | 1; quantity: bigint; displayedPrice: bigint };

export class BodegaSubmissionUnknown extends Error {
  readonly hash: string;
  constructor(hash: string) {
    super("Dingo did not confirm submission. This transaction may still reach Mainnet; check its status before creating another order.");
    this.hash = hash;
  }
}

async function mainnet() {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("Bodega markets require Cardano Mainnet.");
  await assertDingoTransactionBackends();
}

async function identity(api: Cip30WalletApi, guard: () => void) {
  await assertWalletSession(api, guard);
  const address = Core.Address.fromBytes(Core.HexBlob(await api.getChangeAddress()));
  guard();
  const { paymentPart, delegationPart } = address.getProps();
  if (
    address.getNetworkId() !== 1 ||
    paymentPart?.type !== Core.CredentialType.KeyHash ||
    delegationPart?.type !== Core.CredentialType.KeyHash
  ) throw new Error("Connect a Mainnet wallet with payment and stake signing keys.");
  return { address, payment: String(paymentPart.hash), stake: String(delegationPart.hash) };
}

async function tipSlot(guard: () => void): Promise<number> {
  const tip = await blockfrostFetch<{ slot: number }>("/api/v0/blocks/latest");
  guard();
  if (!Number.isSafeInteger(tip.slot) || tip.slot < 4492800 || tip.slot > Number.MAX_SAFE_INTEGER - 600)
    throw new Error("Dingo returned an invalid Mainnet tip.");
  return tip.slot;
}

async function currentMarket(action: BodegaAction, guard: () => void): Promise<BodegaMarket> {
  const { key, outcome } = action;
  const market = await readBodegaMarketAt(action.infoPoint, action.predictionPoint);
  guard();
  if (market.key !== key) throw new Error("This Bodega market no longer matches the selected order.");
  const winner = await readBodegaWinner(market);
  guard();
  const tip = await blockfrostFetch<{ time: number }>("/api/v0/blocks/latest");
  guard();
  if (!Number.isSafeInteger(tip.time)) throw new Error("Dingo returned an invalid Mainnet time.");
  if (action.kind === "claim") {
    if (winner !== outcome || market.deadline > tip.time * 1000)
      throw new Error("This outcome is not confirmed as a winning claim.");
  } else if (winner !== null || market.deadline <= tip.time * 1000)
    throw new Error("This Bodega market is no longer open for trading.");
  if (market.paymentAsset !== "lovelace")
    throw new Error("This Bodega market uses an unsupported payment asset.");
  return market;
}

export async function prepareBodegaAction(
  api: Cip30WalletApi,
  action: BodegaAction,
  guard: () => void,
) {
  const { outcome, quantity } = action;
  if (quantity <= 0n || quantity > MAX_QUANTITY) throw new Error("Enter a positive share quantity within the ledger limit.");
  await mainnet();
  const owner = await identity(api, guard);
  const market = await currentMarket(action, guard);
  const { blaze } = await getBlaze(api);
  guard();
  const asset = Core.AssetId(market.sharePolicy + Core.toHex(new TextEncoder().encode(market.outcomes[outcome])));
  if (action.kind !== "buy") {
    const available = await blaze.wallet.getUnspentOutputs();
    guard();
    const balance = available.reduce((sum, utxo) => sum + (utxo.output().amount().multiasset()?.get(asset) ?? 0n), 0n);
    if (balance < quantity) throw new Error("The connected wallet does not hold enough shares.");
  }
  const [hash, index] = market.key.split("#");
  if (!/^[0-9a-f]{64}$/.test(hash) || !/^\d+$/.test(index)) throw new Error("Bodega market reference is invalid.");
  const price = action.kind === "claim" ? 0n : bodegaQuote(market, outcome, quantity, action.kind);
  if (price !== action.displayedPrice)
    throw new Error("The Bodega price changed. Refresh the market and review a new transaction.");
  const baseCost = price * quantity;
  const fee = action.kind === "buy" ? baseCost * (market.adminFee + POSITION_FEE) / 10000n : 0n;
  const coin = market.envelope + BATCHER_FEE + (action.kind === "buy" ? baseCost + fee : 0n);
  if (coin > MAX_QUANTITY || market.adminFee < 0n || market.adminFee > 10000n)
    throw new Error("Bodega market fee or amount exceeds the ledger limit.");
  const datum = pd.con(0, [
    pd.con(0, [pd.bytes(hash), pd.int(BigInt(index))]),
    pd.bytes(owner.payment),
    pd.con(0, [pd.bytes(owner.stake)]),
    pd.con(action.kind === "buy" ? 0 : action.kind === "sell" ? 1 : 2),
    pd.int(quantity),
    pd.int(BATCHER_FEE),
    pd.int(action.kind === "claim" ? 0n : POSITION_FEE),
    pd.int(price),
    pd.con(outcome),
  ]);
  const destination = Core.addressFromCredential(1, Core.Credential.fromCore({
    type: Core.CredentialType.ScriptHash,
    hash: Core.Hash28ByteBase16(market.positionScript),
  }));
  const output = new Core.TransactionOutput(destination, new Core.Value(coin, action.kind === "buy" ? undefined : new Map([[asset, quantity]])));
  output.setDatum(Core.Datum.newInlineData(datum));
  if (output.amount().coin() < calculateMinAda(output, blaze.params.coinsPerUtxoByte))
    throw new Error("The Bodega position output is below the ledger minimum ADA.");
  const validUntil = (await tipSlot(guard)) + 600;
  const tx = await blaze.newTransaction()
    .addOutput(Core.TransactionOutput.fromCbor(output.toCbor()))
    .addRequiredSigner(Core.Ed25519KeyHashHex(owner.payment))
    .setValidUntil(Core.Slot(validUntil))
    .complete();
  guard();
  if (
    !tx.isValid() ||
    tx.body().outputs()[0]?.toCbor() !== output.toCbor() ||
    tx.body().mint()?.size ||
    tx.body().outputs().slice(1).some((change) => change.address().toBytes() !== owner.address.toBytes()) ||
    (tx.body().collateralReturn() && tx.body().collateralReturn()!.address().toBytes() !== owner.address.toBytes())
  ) throw new Error("The built Bodega transaction differs from the reviewed outputs.");
  const funding = await assertTransactionNetwork(tx, guard, blaze.provider);
  const keys = [...new Set([owner.payment, ...funding.flatMap((utxo) => {
    const credential = utxo.output().address().getProps().paymentPart;
    return credential?.type === Core.CredentialType.KeyHash ? [String(credential.hash)] : [];
  })])];
  return {
    tx, blaze, output, action, asset, price, baseCost, fee, quantity, validUntil,
    infoPoint: market.infoPoint, predictionPoint: market.predictionPoint,
    owner: owner.address.toBytes(), keys,
    snapshot: funding.map((utxo) => utxo.toCbor()),
    body: tx.body().toCbor(), auxiliary: tx.auxiliaryData()?.toCbor(),
  };
}

export type BodegaDraft = Awaited<ReturnType<typeof prepareBodegaAction>>;

export async function submitBodegaAction(api: Cip30WalletApi, draft: BodegaDraft, guard: () => void) {
  const current = async () => {
    await mainnet();
    if ((await identity(api, guard)).address.toBytes() !== draft.owner)
      throw new Error("Wallet account changed. Build a new Bodega transaction.");
    if ((await tipSlot(guard)) >= draft.validUntil)
      throw new Error("Bodega draft expired. Build a new transaction.");
    const market = await currentMarket(draft.action, guard);
    const asset = market.sharePolicy + Core.toHex(new TextEncoder().encode(market.outcomes[draft.action.outcome]));
    const price = draft.action.kind === "claim" ? 0n : bodegaQuote(market, draft.action.outcome, draft.action.quantity, draft.action.kind);
    if (market.infoPoint !== draft.infoPoint ||
      (draft.action.kind !== "claim" && market.predictionPoint !== draft.predictionPoint) ||
      asset !== draft.asset || price !== draft.price || draft.output.address().toBech32() !== Core.addressFromCredential(1, Core.Credential.fromCore({
      type: Core.CredentialType.ScriptHash,
      hash: Core.Hash28ByteBase16(market.positionScript),
    })).toBech32() || draft.output.amount().coin() !== market.envelope + BATCHER_FEE + (draft.action.kind === "buy" ? draft.baseCost + draft.fee : 0n))
      throw new Error("Bodega market terms changed. Build a new transaction.");
    const original = draft.snapshot.map((cbor) => Core.TransactionUnspentOutput.fromCbor(cbor));
    const actual = await draft.blaze.provider.resolveUnspentOutputs(original.map((utxo) => utxo.input()));
    guard();
    if (actual.length !== original.length || original.some((expected) => !actual.some((utxo) => utxo.toCbor() === expected.toCbor())))
      throw new Error("Bodega funding changed or was spent.");
  };
  await current();
  if (!draft.tx.isValid() || draft.tx.body().toCbor() !== draft.body || draft.tx.auxiliaryData()?.toCbor() !== draft.auxiliary)
    throw new Error("The reviewed Bodega transaction changed.");
  const signed = await draft.blaze.signTransaction(Core.Transaction.fromCbor(draft.tx.toCbor()));
  await current();
  if (!signed.isValid() || signed.body().toCbor() !== draft.body || signed.auxiliaryData()?.toCbor() !== draft.auxiliary)
    throw new Error("Wallet changed the reviewed Bodega transaction.");
  for (const key of draft.keys) assertSignedWithKey(signed, key, "Wallet did not sign every Bodega funding key.");
  await assertTransactionNetwork(signed, guard, draft.blaze.provider);
  let attempted = false;
  try {
    return String(await draft.blaze.provider.postTransactionToChain(signed, guard, () => { attempted = true; }));
  } catch (cause) {
    if (attempted) throw new BodegaSubmissionUnknown(String(signed.getId()));
    throw cause;
  }
}
