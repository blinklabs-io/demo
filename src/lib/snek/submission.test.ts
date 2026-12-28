import { beforeEach, expect, it, vi } from "vitest";
import { blockfrostFetch } from "../dingo/blockfrost";
import { readTransactionConfirmation } from "../dingo/transactionConfirmation";
import { canClearSnekSubmission, clearSnekSubmission, readSnekSubmission, recordSnekSubmission } from "./submission";

vi.mock("../dingo/blockfrost", () => ({ blockfrostFetch: vi.fn() }));
vi.mock("../dingo/transactionConfirmation", () => ({ readTransactionConfirmation: vi.fn() }));

const first = { hash: "11".repeat(32), validUntil: 12345 };
const second = { hash: "22".repeat(32), validUntil: 12346 };

beforeEach(() => { window.localStorage.clear(); vi.restoreAllMocks(); vi.mocked(blockfrostFetch).mockReset(); vi.mocked(readTransactionConfirmation).mockReset(); });

it("restores a submitted transaction for its wallet and blocks a replacement", () => {
  recordSnekSubmission("addr1_owner_a", first);
  expect(readSnekSubmission("addr1_owner_a")).toEqual(first);
  expect(readSnekSubmission("addr1_owner_b")).toBeNull();
  expect(() => recordSnekSubmission("addr1_owner_a", second)).toThrow("still being tracked");
  clearSnekSubmission("addr1_owner_a", second.hash);
  expect(readSnekSubmission("addr1_owner_a")).toEqual(first);
  clearSnekSubmission("addr1_owner_a", first.hash);
  expect(readSnekSubmission("addr1_owner_a")).toBeNull();
});

it("refuses submission when its transaction ID cannot be saved", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
  expect(() => recordSnekSubmission("addr1_owner_a", first)).toThrow("before submission");
  expect(readSnekSubmission("addr1_owner_a")).toBeNull();
});

it("rejects a damaged submission record instead of treating it as clear", () => {
  window.localStorage.setItem("demo:snek:submission:v1:addr1_owner_a", "{}");
  expect(() => readSnekSubmission("addr1_owner_a")).toThrow("invalid");
});

it("keeps a replacement blocked until Dingo confirms or passes the validity window", async () => {
  vi.mocked(readTransactionConfirmation).mockResolvedValue(null);
  vi.mocked(blockfrostFetch).mockResolvedValueOnce({ slot: first.validUntil + 600 }).mockResolvedValueOnce({ slot: first.validUntil + 601 });
  await expect(canClearSnekSubmission(first)).resolves.toBe(false);
  await expect(canClearSnekSubmission(first)).resolves.toBe(true);
  vi.mocked(readTransactionConfirmation).mockResolvedValue({ hash: first.hash, block: "22".repeat(32), valid_contract: true });
  await expect(canClearSnekSubmission(first)).resolves.toBe(true);
  expect(blockfrostFetch).toHaveBeenCalledTimes(2);
});

it("does not release a pending order when Dingo cannot reconcile it", async () => {
  vi.mocked(readTransactionConfirmation).mockResolvedValue(null);
  vi.mocked(blockfrostFetch).mockRejectedValue(new Error("Dingo unavailable"));
  await expect(canClearSnekSubmission(first)).rejects.toThrow("Dingo unavailable");
});

// Mainnet base addresses (payment key, stake key): 11/aa, 22/aa and 11/bb repeated.
const walletAddress = "addr1qyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyd24242424242424242424242424242424242424242424qc5hee8";
const rotatedAddress = "addr1qy3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg424242424242424242424242424242424242424242424qkm6wy5";
const otherWalletAddress = "addr1qyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zydmhwamhwamhwamhwamhwamhwamhwamhwamhwamhwamhwasmvtedc";

it("tracks a submission by stake credential across rotated change addresses", () => {
  const first_address = walletAddress, rotated = rotatedAddress, other_wallet = otherWalletAddress;
  recordSnekSubmission(first_address, first);
  expect(readSnekSubmission(rotated)).toEqual(first);
  expect(() => recordSnekSubmission(rotated, second)).toThrow("still being tracked");
  expect(readSnekSubmission(other_wallet)).toBeNull();
  clearSnekSubmission(rotated, first.hash);
  expect(readSnekSubmission(first_address)).toBeNull();
});
