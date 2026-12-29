import { Core } from "@blaze-cardano/sdk";
import { blockfrostFetch } from "../dingo/blockfrost";
import { DINGO_NETWORK } from "../dingo/config";

export const HERD_POOL_ADDRESS = "addr_test1wrt54cngprrmegkrw8gg4q9lmua365hw58ftnhj43xcadrgkgyc0r";
export const HERD_POOL_NFT = "d74ae26808c7bca2c371d08a80bfdf3b1d52eea1d2b9de5589b1d68d48425f504f4f4c";
export const HERD_USDM = "b554d5464a7892412378e33790c3bbb9fb9f16d6bdd7c18da92b52425553444d";

export type HerdPoolOutput = {
  address: string;
  tx_hash: string;
  output_index: number;
  inline_datum: string | null;
  amount: { unit: string; quantity: string }[];
};

function fields(data: Core.PlutusData, count: number) {
  const constructor = data.asConstrPlutusData();
  if (!constructor || constructor.getAlternative() !== 0n || constructor.getData().getLength() !== count)
    throw new Error("Invalid Herd Breaker pool datum.");
  return Array.from({ length: count }, (_, index) => constructor.getData().get(index));
}

function bytes(data: Core.PlutusData) {
  const value = data.asBoundedBytes();
  if (!value) throw new Error("Invalid Herd Breaker pool datum.");
  return Core.toHex(value);
}

function assertPoolDatum(cbor: string) {
  if (!/^(?:[a-f0-9]{2})+$/i.test(cbor) || cbor.length > 65536)
    throw new Error("Invalid Herd Breaker pool datum.");
  const parts = fields(Core.PlutusData.fromCbor(Core.HexBlob(cbor)), 8);
  const assetA = fields(parts[0], 2);
  const assetB = fields(parts[1], 2);
  if (bytes(assetA[0]) !== "" || bytes(assetA[1]) !== "" ||
    bytes(assetB[0]) + bytes(assetB[1]) !== HERD_USDM ||
    bytes(parts[2]) !== "8eaa54d6f001da04003761d7537d67dfde7eba276783bbbb529c4153" ||
    parts.slice(3).some((part) => part.asInteger() === undefined))
    throw new Error("Unexpected Herd Breaker pool datum.");
}

export async function readHerdPool(signal?: AbortSignal) {
  if (DINGO_NETWORK.id !== "preprod")
    throw new Error("Herd Breaker requires Preprod Dingo data.");
  const genesis = await blockfrostFetch<{ network_magic: number }>("/api/v0/genesis", { signal });
  if (genesis.network_magic !== 1)
    throw new Error("Herd Breaker requires verified Preprod Dingo data.");
  const rows = await blockfrostFetch<HerdPoolOutput[]>(
    `/api/v0/addresses/${HERD_POOL_ADDRESS}/utxos/${HERD_POOL_NFT}?count=100&page=1`,
    { signal },
  );
  if (!Array.isArray(rows) || rows.length > 100)
    throw new Error("Dingo exceeded the Herd Breaker output limit.");
  const matching = rows.filter((row) => row && Array.isArray(row.amount) &&
    row.amount.some((amount) => amount.unit === HERD_POOL_NFT && amount.quantity === "1"));
  if (rows.length !== 1 || matching.length !== 1)
    throw new Error("Herd Breaker pool NFT is unavailable or ambiguous.");
  const output = matching[0];
  if (output.address !== HERD_POOL_ADDRESS || !/^[a-f0-9]{64}$/.test(output.tx_hash) ||
    !Number.isSafeInteger(output.output_index) || output.output_index < 0 || !output.inline_datum ||
    !Array.isArray(output.amount))
    throw new Error("Invalid Herd Breaker pool output.");
  assertPoolDatum(output.inline_datum);
  const amounts = new Map<string, bigint>();
  for (const amount of output.amount) {
    if ((amount.unit !== "lovelace" && !/^[a-f0-9]{56}(?:[a-f0-9]{2}){0,32}$/.test(amount.unit)) ||
      !/^\d+$/.test(amount.quantity) || amounts.has(amount.unit))
      throw new Error("Invalid Herd Breaker pool value.");
    amounts.set(amount.unit, BigInt(amount.quantity));
  }
  if (amounts.get(HERD_POOL_NFT) !== 1n || !amounts.has("lovelace") || !amounts.has(HERD_USDM))
    throw new Error("Incomplete Herd Breaker pool value.");
  return { output, holdings: amounts };
}
