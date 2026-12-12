import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import EpochDetail from "./EpochDetail";

it.each([
  ["relative", 0, 1666656000],
  ["relative", 645, 1722384000],
  ["relative", 646, 1722470400],
  ["relative", 1509, 1797033600],
  ["absolute", 1509, 1797033600],
] as const)("anchors %s era times for epoch %i to network genesis", async (format, epoch, start) => {
  notifyManager.setScheduler(queueMicrotask);
  const genesis = 1666656000;
  vi.spyOn(Date, "now").mockReturnValue((start + 21600) * 1000);
  vi.mocked(fetch).mockImplementation(async (url) => {
    const path = String(url);
    const data = path.endsWith("/genesis") ? { system_start: genesis }
      : path.endsWith("/blocks/latest") ? { epoch: 1509, epoch_slot: 21600 }
      : path.endsWith("/network/eras") ? [
        { start: { epoch: 0, time: format === "relative" ? 0 : genesis }, end: { epoch: 0 }, parameters: { epoch_length: 4320, slot_length: 20 } },
        { start: { epoch: 0, time: format === "relative" ? 0 : genesis }, end: { epoch: 646 }, parameters: { epoch_length: 86400, slot_length: 1 } },
        { start: { epoch: 646, time: format === "relative" ? 55814400 : genesis + 55814400 }, end: { epoch: 1510 }, parameters: { epoch_length: 86400, slot_length: 1 } },
      ] : null;
    return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(async () => root.render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[`/epoch/${epoch}`]}><Routes><Route path="/epoch/:epoch" element={<EpochDetail />} /></Routes></MemoryRouter></QueryClientProvider>));
    expect(container.querySelector(".epoch-bounds")?.textContent).toContain(new Date(start * 1000).toLocaleString());
    expect(container.querySelector(".epoch-bounds")?.textContent).toContain(new Date((start + 86400) * 1000).toLocaleString());
    expect(container.querySelector('[role="meter"]')?.getAttribute("aria-valuenow")).toBe("25");
    expect(container.textContent).toContain("18h 0m");
  } finally {
    await act(async () => root.unmount());
    client.clear();
    vi.restoreAllMocks();
    notifyManager.setScheduler((callback) => setTimeout(callback, 0));
  }
});

it.each([-1, null, "1666656000"])("does not display epoch dates with invalid genesis time %s", async (system_start) => {
  notifyManager.setScheduler(queueMicrotask);
  vi.mocked(fetch).mockImplementation(async (url) => {
    const path = String(url);
    const data = path.endsWith("/genesis") ? { system_start }
      : path.endsWith("/blocks/latest") ? { epoch: 1509, epoch_slot: 21600 }
      : path.endsWith("/network/eras") ? [{ start: { epoch: 646, time: 55814400 }, end: null, parameters: { epoch_length: 86400, slot_length: 1 } }]
      : null;
    return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  // The always-mounted health strip may have loaded genesis before this page.
  client.setQueryData(["dingo", "genesis"], { system_start });
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(async () => root.render(<QueryClientProvider client={client}><MemoryRouter><EpochDetail /></MemoryRouter></QueryClientProvider>));
    expect(container.textContent).toContain("Dingo returned an invalid network genesis time.");
    expect(container.querySelector(".epoch-bounds")).toBeNull();
    expect(container.querySelector('[role="meter"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    client.clear();
    notifyManager.setScheduler((callback) => setTimeout(callback, 0));
  }
});

it("loads and refreshes latest parameters independently of a failing block clock", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  notifyManager.setScheduler(queueMicrotask);
  const parameters = { epoch: 10, min_fee_a: 44, min_fee_b: 155381, max_block_size: 90112, max_tx_size: 16384, key_deposit: "2000000", pool_deposit: "500000000", a0: 0.3, rho: 0.003, tau: 0.2, protocol_major_ver: 11, protocol_minor_ver: 0, min_pool_cost: "170000000" };
  let reads = 0;
  vi.mocked(fetch).mockImplementation(async (url) => {
    const path = String(url);
    if (path.endsWith("/epochs/latest/parameters")) {
      reads++;
      return new Response(JSON.stringify({ ...parameters, protocol_minor_ver: reads - 1 }), { headers: { "Content-Type": "application/json" } });
    }
    return new Response('{"message":"Clock unavailable"}', { status: 503, headers: { "Content-Type": "application/json" } });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const container = document.createElement("div");
  const actualRoot = createRoot(container);
  try {
    await act(async () => actualRoot.render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/epoch"]}><Routes><Route path="/epoch" element={<EpochDetail />} /></Routes></MemoryRouter></QueryClientProvider>));
    expect(container.textContent).toContain("11.0");
    expect(reads).toBe(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(reads).toBe(2);
    expect(container.textContent).toContain("11.1");
  } finally {
    await act(async () => { actualRoot.unmount(); });
    client.clear();
    vi.useRealTimers();
    notifyManager.setScheduler((callback) => setTimeout(callback, 0));
  }
});
