import { Core } from "@blaze-cardano/sdk";
import { blockfrostFetch } from "../dingo/blockfrost";
import { DINGO_NETWORK } from "../dingo/config";
import { bytesToHex } from "../dingo/utxorpc/bytes";
import { parseOutpoint, readScriptOutpoint } from "../dingo/ownedScriptOutputs";

// V3 protocol config 1, identified by its on-chain authentication NFTs.
const AUTH_POLICY = "cca8aa92d4d48d49f4b0e479320389c8315bbeafcd835965a479a74a";
const INFO_ASSET = AUTH_POLICY + "50524f4a4543545f494e464f5f4e4654";
const PREDICTION_ASSET = AUTH_POLICY + "50524f4a4543545f50524544494354494f4e5f4e4654";
const INFO_ADDRESS = "addr1xx4hfyjua6sfez6rgv00mqrp9u5z4jzf7tkafpkcllzunjagl7dv5f8n43cyguzxv2xu3vnqdynvj5nxu2yere25k4kqpzu40k";
const PREDICTION_ADDRESS = "addr1x9s6vvzx76v8g4xmlk28wlgutya4surfckfzlhyk9lf2jr9gl7dv5f8n43cyguzxv2xu3vnqdynvj5nxu2yere25k4kqntyswm";

type Output = {
  tx_hash: string;
  output_index: number;
  amount: { unit: string; quantity: string }[];
  inline_datum: string | null;
};

export type BodegaMarket = {
  key: string;
  name: string;
  deadline: number;
  paymentAsset: string;
  sharePolicy: string;
  oracleAsset: string;
  outcomes: [string, string];
  positionScript: string;
  envelope: bigint;
  adminFee: bigint;
  infoPoint: string;
  predictionPoint: string;
  predictionCoin: bigint;
  poolValue: bigint;
  liquidityParameter: bigint;
  shares: [bigint, bigint];
  prices: [bigint, bigint];
};

function fields(data: Core.PlutusData, length: number): Core.PlutusData[] {
  const constructor = data.asConstrPlutusData();
  const list = constructor?.getData();
  if (!constructor || constructor.getAlternative() !== 0n || !list || list.getLength() !== length)
    throw new Error("Unexpected Bodega market datum.");
  return Array.from({ length }, (_, index) => list.get(index));
}

function integer(data: Core.PlutusData): bigint {
  const value = data.asInteger();
  if (value === undefined) throw new Error("Unexpected Bodega market integer.");
  return value;
}

function hex(data: Core.PlutusData): string {
  const value = data.asBoundedBytes();
  if (!value) throw new Error("Unexpected Bodega market bytes.");
  return bytesToHex(value);
}

function label(data: Core.PlutusData): string {
  const value = data.asBoundedBytes();
  if (!value) throw new Error("Unexpected Bodega market label.");
  return new TextDecoder("utf-8", { fatal: true }).decode(value);
}

function outpoint(row: Output): string {
  return `${row.tx_hash}#${row.output_index}`;
}

function parseDatum(row: Output, length: number): Core.PlutusData[] {
  if (!row.inline_datum) throw new Error(`Bodega output ${outpoint(row)} has no inline datum.`);
  return fields(Core.PlutusData.fromCbor(Core.HexBlob(row.inline_datum)), length);
}

function holdsOne(row: Output, asset: string): boolean {
  return row.amount.filter((item) => item.unit === asset && item.quantity === "1").length === 1;
}

function marketKey(data: Core.PlutusData): string {
  const [hash, index] = fields(data, 2);
  return `${hex(hash)}#${integer(index)}`;
}

async function outputsAt(address: string, asset: string, signal?: AbortSignal): Promise<Output[]> {
  const result: Output[] = [];
  for (let page = 1; page <= 20; page++) {
    const rows = await blockfrostFetch<Output[]>(
      `/api/v0/addresses/${address}/utxos/${asset}?count=100&page=${page}`,
      { signal },
    );
    result.push(...rows);
    if (rows.length < 100) return result;
  }
  throw new Error("Bodega has more market outputs than this view can load.");
}

export async function readBodegaMarkets(signal?: AbortSignal): Promise<BodegaMarket[]> {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("Bodega markets require Cardano Mainnet.");
  const [infos, predictions] = await Promise.all([
    outputsAt(INFO_ADDRESS, INFO_ASSET, signal),
    outputsAt(PREDICTION_ADDRESS, PREDICTION_ASSET, signal),
  ]);
  const byKey = new Map<string, Output>();
  for (const prediction of predictions) {
    if (!holdsOne(prediction, PREDICTION_ASSET)) throw new Error("Bodega prediction authentication NFT is invalid.");
    const key = marketKey(parseDatum(prediction, 7)[0]);
    if (byKey.has(key)) throw new Error(`Bodega prediction ${key} is ambiguous.`);
    byKey.set(key, prediction);
  }
  const markets = infos.map((info): BodegaMarket => {
    const key = marketKey(parseDatum(info, 17)[0]);
    const prediction = byKey.get(key);
    if (!prediction) throw new Error(`Bodega prediction ${key} is unavailable.`);
    return decodeBodegaMarket(info, prediction);
  });
  return markets.sort((a, b) => b.deadline - a.deadline || a.key.localeCompare(b.key));
}

function decodeBodegaMarket(info: Output, prediction: Output): BodegaMarket {
    if (!holdsOne(info, INFO_ASSET)) throw new Error("Bodega market authentication NFT is invalid.");
    if (!holdsOne(prediction, PREDICTION_ASSET)) throw new Error("Bodega prediction authentication NFT is invalid.");
    const data = parseDatum(info, 17);
    const key = marketKey(data[0]);
    const state = parseDatum(prediction, 7);
    if (marketKey(state[0]) !== key) throw new Error("Bodega market configuration and state do not match.");
    const deadline = integer(data[4]);
    if (deadline < 0n || deadline > BigInt(Number.MAX_SAFE_INTEGER))
      throw new Error(`Bodega market ${key} has an invalid deadline.`);
    const paymentPolicy = hex(data[5]);
    const paymentName = hex(data[6]);
    const positionScript = hex(data[8]);
    const sharePolicy = hex(data[9]);
    if (positionScript.length !== 56 || sharePolicy.length !== 56)
      throw new Error(`Bodega market ${key} has an invalid script or policy.`);
    const shares: [bigint, bigint] = [integer(state[3]), integer(state[4])];
    const prices: [bigint, bigint] = [integer(state[5]), integer(state[6])];
    if (shares.some((value) => value < 0n) || prices.some((value) => value < 0n || value > 1000000n))
      throw new Error(`Bodega market ${key} has invalid share totals or prices.`);
    return {
      key,
      name: label(data[3]),
      deadline: Number(deadline),
      paymentAsset: paymentPolicy ? paymentPolicy + paymentName : "lovelace",
      sharePolicy,
      oracleAsset: hex(data[10]) + hex(data[11]),
      outcomes: [label(data[15]), label(data[16])],
      positionScript,
      envelope: integer(data[13]),
      adminFee: integer(data[12]),
      infoPoint: outpoint(info),
      predictionPoint: outpoint(prediction),
      predictionCoin: BigInt(prediction.amount.find((item) => item.unit === "lovelace")?.quantity ?? "0"),
      poolValue: integer(state[2]),
      liquidityParameter: integer(data[14]),
      shares,
      prices,
    };
}

function rpcOutput(utxo: Core.TransactionUnspentOutput): Output {
  const output = utxo.output();
  return {
    tx_hash: String(utxo.input().transactionId()),
    output_index: Number(utxo.input().index()),
    amount: [
      { unit: "lovelace", quantity: String(output.amount().coin()) },
      ...[...(output.amount().multiasset() ?? [])].map(([unit, quantity]) => ({ unit: String(unit), quantity: String(quantity) })),
    ],
    inline_datum: output.datum()?.asInlineData()?.toCbor() ?? null,
  };
}

export async function readBodegaMarketAt(infoPoint: string, predictionPoint: string): Promise<BodegaMarket> {
  if (DINGO_NETWORK.id !== "mainnet") throw new Error("Bodega markets require Cardano Mainnet.");
  const [infoUtxo, predictionUtxo] = await Promise.all([
    readScriptOutpoint(parseOutpoint(infoPoint), "Bodega market configuration"),
    readScriptOutpoint(parseOutpoint(predictionPoint), "Bodega market state"),
  ]);
  if (infoUtxo.output().address().toBech32() !== INFO_ADDRESS || predictionUtxo.output().address().toBech32() !== PREDICTION_ADDRESS)
    throw new Error("Bodega market output address changed.");
  const info = rpcOutput(infoUtxo), prediction = rpcOutput(predictionUtxo);
  const key = marketKey(parseDatum(info, 17)[0]);
  const predictionKey = marketKey(parseDatum(prediction, 7)[0]);
  if (key !== predictionKey) throw new Error("Bodega market configuration and state do not match.");
  return decodeBodegaMarket(info, prediction);
}

export function bodegaQuote(market: BodegaMarket, outcome: 0 | 1, quantity: bigint, action: "buy" | "sell") {
  const [yes, no] = market.shares.map(Number);
  const amount = Number(quantity);
  const b = Number(market.liquidityParameter);
  const pool = Number(market.poolValue);
  if (
    !Number.isSafeInteger(yes) || !Number.isSafeInteger(no) ||
    !Number.isSafeInteger(amount) || amount <= 0 ||
    !Number.isSafeInteger(b) || b <= 0 ||
    !Number.isSafeInteger(pool) || pool <= 0 ||
    (action === "sell" && quantity > market.shares[outcome])
  ) throw new Error("The Bodega market state or share quantity cannot be quoted.");
  const signedAmount = action === "buy" ? amount : -amount;
  const nextYes = yes + (outcome === 0 ? signedAmount : 0);
  const nextNo = no + (outcome === 1 ? signedAmount : 0);
  if (nextYes < 0 || nextNo < 0 || !Number.isSafeInteger(nextYes) || !Number.isSafeInteger(nextNo))
    throw new Error("The Bodega share quantity exceeds the market state.");
  const x = nextYes / b;
  const y = nextNo / b;
  const highest = Math.max(x, y);
  const cumulative = b * (highest + Math.log(Math.exp(x - highest) + Math.exp(y - highest))) * 1_000_000;
  const change = action === "buy" ? cumulative - pool : pool - cumulative;
  const price = Math.floor(change / amount);
  if (!Number.isFinite(cumulative) || Math.abs(cumulative) > Number.MAX_SAFE_INTEGER || !Number.isSafeInteger(price) || price <= 0 || price > 1_000_000)
    throw new Error("The Bodega quote exceeds the supported precision.");
  return BigInt(price);
}

export async function readBodegaWinner(market: BodegaMarket, signal?: AbortSignal): Promise<0 | 1 | null> {
  if (!/^[0-9a-f]{56,120}$/.test(market.oracleAsset))
    throw new Error("Bodega oracle asset is invalid.");
  const holders = await blockfrostFetch<{ address: string; quantity: string }[]>(
    `/api/v0/assets/${market.oracleAsset}/addresses?count=2`,
    { signal },
  );
  if (holders.length !== 1 || holders[0].quantity !== "1")
    throw new Error("Bodega oracle output is unavailable or ambiguous.");
  const rows = await blockfrostFetch<Output[]>(
    `/api/v0/addresses/${encodeURIComponent(holders[0].address)}/utxos/${market.oracleAsset}?count=2`,
    { signal },
  );
  if (rows.length !== 1) throw new Error("Bodega oracle output is unavailable or ambiguous.");
  const [choice] = parseDatum(rows[0], 1);
  const winner = label(choice);
  if (winner === `${market.name}_INIT_ORACLE`) return null;
  const index = market.outcomes.indexOf(winner);
  if (index < 0) throw new Error("Bodega oracle winner does not match either outcome.");
  return index as 0 | 1;
}

export async function readBodegaTitles(markets: BodegaMarket[], signal?: AbortSignal) {
  let next = 0;
  const entries: { key: string; title: string; error: string }[] = new Array(markets.length);
  async function worker() {
    while (next < markets.length) {
      const index = next++;
      const market = markets[index];
      try {
        const records = await blockfrostFetch<{ label: string; json_metadata: unknown }[]>(
          `/api/v0/txs/${market.infoPoint.split("#")[0]}/metadata`,
          { signal },
        );
        const metadata = records.find((record) => record.label === "674")?.json_metadata;
        const messages = metadata && typeof metadata === "object" && "msg" in metadata ? metadata.msg : undefined;
        const title = Array.isArray(messages) && typeof messages[0] === "string" &&
          messages[0].startsWith("Bodega Market - ") && typeof messages[1] === "string"
          ? messages[1].trim() : "";
        entries[index] = { key: market.key, title, error: "" };
      } catch (cause) {
        signal?.throwIfAborted();
        entries[index] = { key: market.key, title: "", error: cause instanceof Error ? cause.message : "Could not read market title." };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(2, markets.length) }, () => worker()));
  return {
    titles: Object.fromEntries(entries.filter((entry) => entry.title).map((entry) => [entry.key, entry.title])),
    errors: entries.filter((entry) => entry.error).map((entry) => `${entry.key}: ${entry.error}`),
  };
}
