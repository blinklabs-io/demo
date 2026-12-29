// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { MUSASHI_GRAVITY_POOLS, readMusashiGravityPool } from "./musashi";

const network = vi.hoisted(() => ({ id: "musashi" }));
const fetch = vi.hoisted(() => vi.fn());
vi.mock("../dingo/config", () => ({ DINGO_NETWORK: network }));
vi.mock("../dingo/blockfrost", () => ({ blockfrostFetch: fetch }));

beforeEach(() => {
  network.id = "musashi";
  fetch.mockReset();
});

it("reads only the selected Musashi pool's position outputs", async () => {
  const pool = MUSASHI_GRAVITY_POOLS[0];
  const row = {
    address: pool.address,
    tx_hash: "ab".repeat(32),
    output_index: 0,
    inline_datum: null,
    amount: [
      { unit: "lovelace", quantity: "3000000" },
      { unit: pool.positionPolicy + "00", quantity: "1" },
      { unit: pool.assetB, quantity: "750" },
    ],
  };
  fetch.mockResolvedValueOnce({ network_magic: 164 })
    .mockResolvedValueOnce({ hash: "df70ac384abc81c256e6b808f6a62011b571893dd1fa6e754ec26fb0bb9582bd" })
    .mockResolvedValueOnce([
    row,
    { ...row, tx_hash: "cd".repeat(32), amount: [{ unit: "lovelace", quantity: "9000000" }] },
  ]);
  const result = await readMusashiGravityPool(pool, 1);
  expect(fetch).toHaveBeenNthCalledWith(3, `/api/v0/addresses/${pool.address}/utxos?count=100&page=1`, { signal: undefined });
  expect(result.outputs).toEqual([row]);
  expect(result.holdings.get("lovelace")).toBe(3000000n);
  expect(result.holdings.get(pool.assetB)).toBe(750n);
});

it("rejects an invalid page, pool or network", async () => {
  const pool = MUSASHI_GRAVITY_POOLS[0];
  await expect(readMusashiGravityPool(pool, 0)).rejects.toThrow("page");
  await expect(readMusashiGravityPool({ ...pool }, 1)).rejects.toThrow("verified");
  network.id = "preprod";
  await expect(readMusashiGravityPool(pool, 1)).rejects.toThrow("Musashi");
  network.id = "musashi";
  fetch.mockResolvedValueOnce({ network_magic: 1 });
  await expect(readMusashiGravityPool(pool, 1)).rejects.toThrow("verified Musashi");
  fetch.mockResolvedValueOnce({ network_magic: 164 }).mockResolvedValueOnce({ hash: "ab".repeat(32) });
  await expect(readMusashiGravityPool(pool, 1)).rejects.toThrow("not on this Musashi chain");
});
