import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { GravityMusashiMarket } from "./GravityMusashiMarket";
import { readMusashiGravityPool } from "../../lib/gravity/musashi";

vi.mock("../../lib/gravity/musashi", () => ({
  MUSASHI_GRAVITY_POOLS: [
    { label: "A / B", address: "pool", assetA: "lovelace", assetB: "bb" },
  ],
  readMusashiGravityPool: vi.fn(),
}));
vi.mock("../NetworkLink", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock("../chain/UtxoConstellation", () => ({
  UtxoConstellation: () => null,
}));
vi.mock("./assets", () => ({
  MarketAsset: ({ unit }: { unit: string }) => <span>{unit}</span>,
  MarketLoading: ({ error }: { error?: Error }) => (
    <div role="status">{error?.message ?? "Loading"}</div>
  ),
}));

let host: HTMLDivElement, root: Root, client: QueryClient;
const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 15));
  });
};
const button = (label: string) =>
  [...host.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label,
  );
beforeEach(async () => {
  vi.mocked(readMusashiGravityPool).mockImplementation((async (
    _pool: unknown,
    page: number,
  ) => ({
    outputs: [],
    holdings: new Map<string, bigint>(),
    partial: page === 1,
  })) as unknown as typeof readMusashiGravityPool);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <GravityMusashiMarket />
      </QueryClientProvider>,
    );
  });
  await settle();
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  host.remove();
  vi.clearAllMocks();
});

it("scopes an empty filtered page to that page and keeps Next available", async () => {
  await vi.waitFor(() =>
    expect(host.textContent).toContain("No position outputs on this page."),
  );
  expect(host.textContent).not.toContain("for this pool");
  expect(button("Next outputs")!.disabled).toBe(false);
  await act(async () => button("Next outputs")!.click());
  await settle();
  expect(host.textContent).toContain("Output page 2");
  expect(host.textContent).toContain("No position outputs on this page.");
  expect(button("Next outputs")!.disabled).toBe(true);
  expect(button("← Previous outputs")!.disabled).toBe(false);
});
