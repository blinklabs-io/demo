import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { recordSnekSubmission } from "../../lib/snek/submission";
import { SnekMarket } from "./SnekMarket";

const state = vi.hoisted(() => ({
  wallet: { status: "connected", connectionId: 1, changeAddress: "addr1_owner_a", walletApi: {} },
  reads: [] as { owner: string; cursor: string }[],
  tracking: undefined as { hash: string; unknown: boolean; submitted: (hash: string) => void } | undefined,
}));
vi.mock("../../lib/dingo/config", () => ({ DINGO_NETWORK: { id: "mainnet", label: "Mainnet" } }));
vi.mock("../../stores/walletStore", () => ({ useWalletStore: () => state.wallet }));
vi.mock("../../lib/dingo/transactionConfirmation", () => ({ readTransactionConfirmation: async () => null }));
vi.mock("../../lib/dingo/blockfrost", () => ({ blockfrostFetch: async () => ({ slot: 0 }) }));
vi.mock("../NetworkLink", () => ({ Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock("./MarketTransaction", () => ({ MarketConfirmation: ({ tracking }: { tracking: { hash: string; unknown: boolean; submitted: (hash: string) => void } }) => { state.tracking = tracking; return <output data-tracked-hash data-unknown={String(tracking.unknown)}>{tracking.hash}</output>; }, MarketTransaction: () => null }));
vi.mock("./assets", () => ({ MarketAsset: () => null, MarketLoading: () => null }));
vi.mock("../../lib/snek/read", () => ({
  readSnekPoolPage: async () => ({ pools: [], errors: [], hasNext: false }),
  readSnekOrder: async () => undefined,
  readSnekWalletOrders: async (_api: unknown, owner: string, cursor: string) => {
    state.reads.push({ owner, cursor });
    return { records: [], errors: [], nextToken: cursor ? "" : "next-page" };
  },
}));

let root: Root, host: HTMLDivElement, client: QueryClient;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear(); state.reads = [];
  state.wallet = { status: "connected", connectionId: 1, changeAddress: "addr1_owner_a", walletApi: {} };
  host = document.createElement("div"); root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(async () => { await act(async () => root.unmount()); client.clear(); });

it("starts the new wallet at the first order page after an account switch", async () => {
  await act(async () => root.render(<QueryClientProvider client={client}><SnekMarket /></QueryClientProvider>));
  await vi.waitFor(() => expect(state.reads).toContainEqual({ owner: "addr1_owner_a", cursor: "" }));
  const next = await vi.waitFor(() => {
    const button = [...host.querySelectorAll("button")].find(button => button.textContent === "Next orders");
    if (!button) throw new Error("Missing next order page input");
    return button;
  });
  await act(async () => next.click());
  await vi.waitFor(() => expect(state.reads).toContainEqual({ owner: "addr1_owner_a", cursor: "next-page" }));
  state.wallet = { status: "connected", connectionId: 2, changeAddress: "addr1_owner_b", walletApi: {} };
  await act(async () => root.render(<QueryClientProvider client={client}><SnekMarket /></QueryClientProvider>));
  await vi.waitFor(() => expect(state.reads).toContainEqual({ owner: "addr1_owner_b", cursor: "" }));
  expect(state.reads.some(read => read.owner === "addr1_owner_b" && read.cursor === "next-page")).toBe(false);
});

it("restores an interrupted submission for the same wallet after remount", async () => {
  const hash = "ab".repeat(32);
  recordSnekSubmission("addr1_owner_a", { hash, validUntil: 12345 });
  await act(async () => root.render(<QueryClientProvider client={client}><SnekMarket /></QueryClientProvider>));
  expect(host.querySelector("[data-tracked-hash]")?.textContent).toBe(hash);
  await act(async () => root.unmount());
  root = createRoot(host);
  await act(async () => root.render(<QueryClientProvider client={client}><SnekMarket /></QueryClientProvider>));
  expect(host.querySelector("[data-tracked-hash]")?.textContent).toBe(hash);
});

it("keeps tracking a submission when the wallet rotates its change address", async () => {
  const hash = "cd".repeat(32);
  const walletAddress = "addr1qyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyd24242424242424242424242424242424242424242424qc5hee8";
  const rotatedAddress = "addr1qy3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg424242424242424242424242424242424242424242424qkm6wy5";
  state.wallet = { status: "connected", connectionId: 1, changeAddress: walletAddress, walletApi: {} };
  recordSnekSubmission(walletAddress, { hash, validUntil: 12345 });
  await act(async () => root.render(<QueryClientProvider client={client}><SnekMarket /></QueryClientProvider>));
  expect(host.querySelector("[data-tracked-hash]")?.textContent).toBe(hash);
  state.wallet = { status: "connected", connectionId: 1, changeAddress: rotatedAddress, walletApi: {} };
  await act(async () => root.render(<QueryClientProvider client={client}><SnekMarket /></QueryClientProvider>));
  expect(host.querySelector("[data-tracked-hash]")?.textContent).toBe(hash);
});

it("does not mark an accepted submission unconfirmed when the wallet rotates its change address", async () => {
  const hash = "ef".repeat(32);
  const walletAddress = "addr1qyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyd24242424242424242424242424242424242424242424qc5hee8";
  const rotatedAddress = "addr1qy3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg3zyg424242424242424242424242424242424242424242424qkm6wy5";
  state.wallet = { status: "connected", connectionId: 1, changeAddress: walletAddress, walletApi: {} };
  await act(async () => root.render(<QueryClientProvider client={client}><SnekMarket /></QueryClientProvider>));
  recordSnekSubmission(walletAddress, { hash, validUntil: 12345 });
  await act(async () => state.tracking?.submitted(hash));
  expect(host.querySelector("[data-tracked-hash]")?.getAttribute("data-unknown")).toBe("false");
  state.wallet = { status: "connected", connectionId: 1, changeAddress: rotatedAddress, walletApi: {} };
  await act(async () => root.render(<QueryClientProvider client={client}><SnekMarket /></QueryClientProvider>));
  expect(host.querySelector("[data-tracked-hash]")?.textContent).toBe(hash);
  expect(host.querySelector("[data-tracked-hash]")?.getAttribute("data-unknown")).toBe("false");
});
