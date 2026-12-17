import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import NetworkDetail from "./NetworkDetail";

vi.mock("../../components/explorer/CapacityCockpit", () => ({ CapacityCockpit: () => null }));

it.each(["relative", "absolute"])("normalizes %s Unix era start and end boundaries against genesis", async (format) => {
  notifyManager.setScheduler(queueMicrotask);
  const system_start = 1666656000;
  const time = (relative: number) => format === "relative" ? relative : system_start + relative;
  vi.mocked(fetch).mockImplementation(async (url) => {
    const path = String(url);
    const data = path.endsWith("/genesis") ? {
      system_start, network_magic: 2, max_lovelace_supply: "45000000000000000",
      epoch_length: 86400, slot_length: 1, slots_per_kes_period: 129600,
      max_kes_evolutions: 62, security_param: 432, update_quorum: 5, active_slots_coefficient: 0.05,
    } : path.endsWith("/network/eras") ? [
      { start: { epoch: 0, slot: 0, time: time(0) }, end: { epoch: 0, slot: 0, time: time(0) }, parameters: { epoch_length: 4320, slot_length: 20, safe_zone: 864 } },
      { start: { epoch: 0, slot: 0, time: time(0) }, end: { epoch: 646, slot: 55814400, time: time(55814400) }, parameters: { epoch_length: 86400, slot_length: 1, safe_zone: 25920 } },
      { start: { epoch: 646, slot: 55814400, time: time(55814400) }, end: null, parameters: { epoch_length: 86400, slot_length: 1, safe_zone: 25920 } },
    ] : path.endsWith("/parameters") ? { protocol_major_ver: 9 } : null;
    return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(async () => root.render(<QueryClientProvider client={client}><MemoryRouter><NetworkDetail /></MemoryRouter></QueryClientProvider>));
    const rows = container.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(3);
    expect(rows[0].querySelector("time")?.dateTime).toBe("2022-10-25T00:00:00.000Z");
    expect(rows[0].lastElementChild?.textContent).toBe(new Date(system_start * 1000).toLocaleString());
    expect(rows[1].lastElementChild?.textContent).toBe(new Date(1722470400 * 1000).toLocaleString());
    expect(rows[2].querySelector("time")?.dateTime).toBe("2024-08-01T00:00:00.000Z");
    expect(rows[2].lastElementChild?.textContent).not.toBe(rows[1].lastElementChild?.textContent);
    expect(rows[2].lastElementChild?.textContent).not.toBe(new Date(1722470400 * 1000).toLocaleString());
  } finally {
    await act(async () => root.unmount());
    client.clear();
    notifyManager.setScheduler((callback) => setTimeout(callback, 0));
  }
});
