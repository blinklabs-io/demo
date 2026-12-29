import { DINGO_NETWORK } from "../dingo/config";
import { blockfrostFetch } from "../dingo/blockfrost";
import type { GravityUtxo } from "./data";

const gravA = "71e4d3baa7040d6d7f8c20ca6a906d1a0c139a682bd325fb93abc922475241562d41";
const gravB = "f222aaa0efba2fa0d1eaab2854f11872898c20c86ea591bd09596560475241562d42";
const gravC = "8919eeb9b34edb33bf7ba5dd0f6b432c85e42c733667cd030d83846e475241562d43";
const gravD = "7eb6d368dad02ff79802b628900dfea139dcb2e37da2158bbc8452e4475241562d44";

export const MUSASHI_GRAVITY_POOLS = [
  {
    label: "ADA / GRAV-A",
    address: "addr_test1xpkyzjycmg2s4x80tvgmhl4627nev8wp6q4d98eht6wwg5a49k9amttzt56zwps5av4sw56a3jl7jq3qhh600kr28dsqvy5jhj",
    positionPolicy: "6c414898da150a98ef5b11bbfeba57a7961dc1d02ad29f375e9ce453",
    assetA: "lovelace",
    assetB: gravA,
  },
  {
    label: "ADA / GRAV-B",
    address: "addr_test1xzmwy3f3ptyh859z7h7u2y84q34f2ucu5w2wu9xgvdlxqga49k9amttzt56zwps5av4sw56a3jl7jq3qhh600kr28dsqpywg3p",
    positionPolicy: "b6e245310ac973d0a2f5fdc510f5046a95731ca394ee14c8637e6023",
    assetA: "lovelace",
    assetB: gravB,
  },
  {
    label: "GRAV-A / GRAV-C",
    address: "addr_test1xqfhwtsj7qh2ya3y6m6lxarn42d0xsggtfkqevwgqcn680949k9amttzt56zwps5av4sw56a3jl7jq3qhh600kr28dsq232fzu",
    positionPolicy: "13772e12f02ea27624d6f5f37473aa9af341085a6c0cb1c80627a3bc",
    assetA: gravA,
    assetB: gravC,
  },
  {
    label: "GRAV-B / GRAV-D",
    address: "addr_test1xp3dsl2tx3s44mh85veuspkdfv49086qp3z59s2qhhh5ax449k9amttzt56zwps5av4sw56a3jl7jq3qhh600kr28dsq8rfk0w",
    positionPolicy: "62d87d4b34615aeee7a333c806cd4b2a579f400c4542c140bdef4e9a",
    assetA: gravB,
    assetB: gravD,
  },
  {
    label: "GRAV-C / GRAV-D",
    address: "addr_test1xp04xptwa3j3eqq5vzjyujdgdj2tk2enkm2u5vq0u9f7ne449k9amttzt56zwps5av4sw56a3jl7jq3qhh600kr28dsq5yzmah",
    positionPolicy: "5f53056eec651c801460a44e49a86c94bb2b33b6d5ca300fe153e9e6",
    assetA: gravC,
    assetB: gravD,
  },
] as const;

export type MusashiGravityPool = (typeof MUSASHI_GRAVITY_POOLS)[number];

export async function readMusashiGravityPool(
  pool: MusashiGravityPool,
  page: number,
  signal?: AbortSignal,
) {
  if (DINGO_NETWORK.id !== "musashi")
    throw new Error("Gravity Musashi pools require Musashi Dingo data.");
  if (!MUSASHI_GRAVITY_POOLS.includes(pool))
    throw new Error("Choose a verified Gravity Musashi pool.");
  if (!Number.isSafeInteger(page) || page < 1)
    throw new Error("Choose a valid Gravity output page.");
  const genesis = await blockfrostFetch<{ network_magic: number }>(
    "/api/v0/genesis",
    { signal },
  );
  if (genesis.network_magic !== 164)
    throw new Error("Gravity requires verified Musashi Dingo data.");
  const deploymentBlock = await blockfrostFetch<{ hash: string }>(
    "/api/v0/blocks/14665",
    { signal },
  );
  if (deploymentBlock.hash !== "df70ac384abc81c256e6b808f6a62011b571893dd1fa6e754ec26fb0bb9582bd")
    throw new Error("The verified Gravity pools are not on this Musashi chain.");
  const rows = await blockfrostFetch<GravityUtxo[]>(
    `/api/v0/addresses/${pool.address}/utxos?count=100&page=${page}`,
    { signal },
  );
  if (!Array.isArray(rows) || rows.length > 100)
    throw new Error("Dingo exceeded the Gravity output page limit.");
  const outputs: GravityUtxo[] = [];
  const outpoints = new Set<string>();
  const holdings = new Map<string, bigint>([[pool.assetA, 0n], [pool.assetB, 0n]]);
  for (const row of rows) {
    const outpoint = `${row.tx_hash}#${row.output_index}`;
    if (row.address !== pool.address || !/^[a-f0-9]{64}$/.test(row.tx_hash) ||
      !Number.isSafeInteger(row.output_index) || row.output_index < 0 || outpoints.has(outpoint) ||
      !Array.isArray(row.amount))
      throw new Error("Invalid Gravity pool output.");
    outpoints.add(outpoint);
    const amounts = new Map<string, bigint>();
    for (const amount of row.amount) {
      if ((amount.unit !== "lovelace" && !/^[a-f0-9]{56}(?:[a-f0-9]{2}){0,32}$/.test(amount.unit)) ||
        !/^\d+$/.test(amount.quantity) || amounts.has(amount.unit))
        throw new Error("Invalid Gravity pool value.");
      amounts.set(amount.unit, BigInt(amount.quantity));
    }
    // The pool's unique position NFTs distinguish its outputs from unrelated transfers to the script address.
    const positions = [...amounts].filter(([unit, quantity]) =>
      unit.startsWith(pool.positionPolicy) && unit.length > 56 && quantity === 1n,
    );
    if (positions.length !== 1) continue;
    outputs.push(row);
    for (const asset of holdings.keys())
      holdings.set(asset, holdings.get(asset)! + (amounts.get(asset) ?? 0n));
  }
  return { outputs, holdings, partial: rows.length === 100 };
}
