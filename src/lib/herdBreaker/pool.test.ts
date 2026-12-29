// @vitest-environment node
import { Core } from "@blaze-cardano/sdk";
import { beforeEach, expect, it, vi } from "vitest";
import { HERD_POOL_ADDRESS, HERD_POOL_NFT, HERD_USDM, readHerdPool } from "./pool";

const network = vi.hoisted(() => ({ id: "preprod" }));
const fetch = vi.hoisted(() => vi.fn());
vi.mock("../dingo/config", () => ({ DINGO_NETWORK: network }));
vi.mock("../dingo/blockfrost", () => ({ blockfrostFetch: fetch }));

const output = {
  address: HERD_POOL_ADDRESS,
  tx_hash: "f435f3aa80822673d59d9235a277d8369bf755a17bd678464fee84c4a9069c82",
  output_index: 0,
  inline_datum: "d8799fd8799f4040ffd8799f581cb554d5464a7892412378e33790c3bbb9fb9f16d6bdd7c18da92b5242445553444dff581c8eaa54d6f001da04003761d7537d67dfde7eba276783bbbb529c41531a2ac275b51a84fded391b000001a26ee4f7481b000001a26ee6cc081a77359400ff",
  amount: [
    { unit: "lovelace", quantity: "2231233849" },
    { unit: HERD_USDM, quantity: "717387189" },
    { unit: HERD_POOL_NFT, quantity: "1" },
  ],
};

function changedDatum(index: number, replacement: Core.PlutusData, nestedIndex?: number) {
  const original = Core.PlutusData.fromCbor(Core.HexBlob(output.inline_datum)).asConstrPlutusData()!.getData();
  const list = new Core.PlutusList();
  for (let i = 0; i < original.getLength(); i++) {
    if (i !== index) { list.add(original.get(i)); continue; }
    if (nestedIndex === undefined) { list.add(replacement); continue; }
    const nested = original.get(i).asConstrPlutusData()!.getData();
    const next = new Core.PlutusList();
    for (let j = 0; j < nested.getLength(); j++) next.add(j === nestedIndex ? replacement : nested.get(j));
    list.add(Core.PlutusData.newConstrPlutusData(new Core.ConstrPlutusData(0n, next)));
  }
  return Core.PlutusData.newConstrPlutusData(new Core.ConstrPlutusData(0n, list)).toCbor();
}

beforeEach(() => {
  network.id = "preprod";
  fetch.mockReset();
});

it("reads the verified pool output and exact holdings", async () => {
  fetch.mockResolvedValueOnce({ network_magic: 1 }).mockResolvedValueOnce([output]);
  const result = await readHerdPool();
  expect(fetch).toHaveBeenNthCalledWith(2, `/api/v0/addresses/${HERD_POOL_ADDRESS}/utxos/${HERD_POOL_NFT}?count=100&page=1`, { signal: undefined });
  expect(result.output).toEqual(output);
  expect(result.holdings.get("lovelace")).toBe(2231233849n);
  expect(result.holdings.get(HERD_USDM)).toBe(717387189n);
});

it("rejects a different network, missing NFT, or altered datum", async () => {
  network.id = "preview";
  await expect(readHerdPool()).rejects.toThrow("Preprod");
  network.id = "preprod";
  fetch.mockResolvedValueOnce({ network_magic: 2 });
  await expect(readHerdPool()).rejects.toThrow("verified Preprod");
  fetch.mockResolvedValueOnce({ network_magic: 1 }).mockResolvedValueOnce([{ ...output, amount: output.amount.slice(0, 2) }]);
  await expect(readHerdPool()).rejects.toThrow("pool NFT");
  fetch.mockResolvedValueOnce({ network_magic: 1 }).mockResolvedValueOnce([{ ...output, inline_datum: "d87980" }]);
  await expect(readHerdPool()).rejects.toThrow("pool datum");
});

it.each([
  ["ADA identity", 0, Core.PlutusData.newBytes(Core.fromHex("aa".repeat(28))), 0],
  ["USDM identity", 1, Core.PlutusData.newBytes(Core.fromHex("55534458")), 1],
  ["order contract", 2, Core.PlutusData.newBytes(Core.fromHex("bb".repeat(28))), undefined],
  ["reference price type", 3, Core.PlutusData.newBytes(Core.fromHex("01")), undefined],
] as const)("rejects an altered %s in a complete pool datum", async (_label, index, replacement, nestedIndex) => {
  fetch.mockResolvedValueOnce({ network_magic: 1 })
    .mockResolvedValueOnce([{ ...output, inline_datum: changedDatum(index, replacement, nestedIndex) }]);
  await expect(readHerdPool()).rejects.toThrow("Herd Breaker pool datum");
});

it("accepts later integer values in a complete pool datum", async () => {
  const later = { ...output, inline_datum: changedDatum(3, Core.PlutusData.newInteger(42n)) };
  fetch.mockResolvedValueOnce({ network_magic: 1 }).mockResolvedValueOnce([later]);
  await expect(readHerdPool()).resolves.toMatchObject({ output: later });
});
