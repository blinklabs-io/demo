import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes, useNavigate, type NavigateFunction } from "react-router";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import AddressDetail from "./AddressDetail";
import AssetDetail from "./AssetDetail";
import DRepDetail from "./DRepDetail";
import PoolDetail from "./PoolDetail";

vi.mock("../../components/chain/AssetDistribution", () => ({
  AssetDistribution: () => <section>Ownership distribution</section>,
}));

// Like a browser fetch against a slow Dingo endpoint: it never answers, and
// rejects only when its signal aborts.
function hangingFetch() {
  const calls: Array<{ path: string; signal?: AbortSignal | null }> = [];
  vi.mocked(fetch).mockImplementation((input, init) => {
    const signal = init?.signal;
    calls.push({ path: new URL(String(input)).pathname, signal });
    return new Promise<Response>((_, reject) => {
      if (signal?.aborted) reject(signal.reason);
      signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  });
  return calls;
}

const cases: Array<{ kind: string; route: string; element: ReactElement; detail: (id: string) => string; ids: string[] }> = [
  { kind: "drep", route: "/drep/:drepId", element: <DRepDetail />, detail: (id) => `/api/v0/governance/dreps/${id}`, ids: ["drep1cancela", "drep1cancelb"] },
  { kind: "asset", route: "/asset/:assetId", element: <AssetDetail />, detail: (id) => `/api/v0/assets/${id}`, ids: ["aa".repeat(29), "bb".repeat(29), "cc".repeat(29)] },
  { kind: "pool", route: "/pool/:poolId", element: <PoolDetail />, detail: (id) => `/api/v0/pools/${id}`, ids: ["pool1cancela", "pool1cancelb", "pool1cancelc"] },
  { kind: "address", route: "/address/:address", element: <AddressDetail />, detail: (id) => `/api/v0/addresses/${id}`, ids: ["addr_test1cancela", "addr_test1cancelb", "addr_test1cancelc"] },
];

it.each(cases)("aborts a left $kind detail page's requests so the next $kind page is fetched at once", async ({ kind, route, element, detail, ids }) => {
  const calls = hangingFetch();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let navigate!: NavigateFunction;
  function CaptureNavigate() {
    navigate = useNavigate();
    return null;
  }
  const container = document.createElement("div");
  const root = createRoot(container);
  notifyManager.setScheduler(queueMicrotask);
  try {
    await act(async () => root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[`/${kind}/${ids[0]}`]}>
          <CaptureNavigate />
          <Routes><Route path={route} element={element} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ));
    for (const id of ids.slice(1)) await act(async () => navigate(`/${kind}/${id}`));

    const last = ids.at(-1)!;
    expect(calls.map((call) => call.path)).toContain(detail(last));
    const left = calls.filter((call) => ids.slice(0, -1).some((id) => call.path.startsWith(detail(id))));
    expect(left.length).toBeGreaterThan(0);
    expect(left.filter((call) => !call.signal?.aborted).map((call) => call.path)).toEqual([]);
    expect(container.textContent).not.toMatch(/abort/i);
  } finally {
    await act(async () => root.unmount());
    client.clear();
    notifyManager.setScheduler((callback) => setTimeout(callback, 0));
  }
});
