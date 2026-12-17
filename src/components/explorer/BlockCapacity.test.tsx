import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { getSyncClient } from "../../lib/dingo/utxorpc/streaming";
import { hexToBytes } from "../../lib/dingo/utxorpc/bytes";
import { BlockCapacity } from "./BlockCapacity";
import { BlockHeaderVersion } from "./BlockHeaderVersion";
import { RecentHeaderVersions } from "./RecentHeaderVersions";

vi.mock("../../lib/dingo/utxorpc/streaming", () => ({ getSyncClient: vi.fn() }));
afterEach(() => notifyManager.setScheduler((callback) => setTimeout(callback, 0)));

it.each(["full", "missing", "pre-plutus"])("shares the header read and limits capacity by memory, missing limits, or pre-Plutus limits (mode=%s)", async (mode) => {
  notifyManager.setScheduler(queueMicrotask);
  const hash = "11".repeat(32);
  const missing = mode === "missing", prePlutus = mode === "pre-plutus";
  const header = `828a${"00".repeat(6)}1903840000820b0040`;
  const legacy = `828f${"00".repeat(7)}190384${"00".repeat(5)}040040`;
  const nativeBytes = hexToBytes(prePlutus ? `820484${legacy}8081a0a0` : `820785${header}8081a1058184000000821903e801a080`);
  const fetchBlock = vi.fn(async () => ({ nativeBytes, parsedBlock: { header: { hash: hexToBytes(hash) } } }));
  vi.mocked(getSyncClient).mockReturnValue({ fetchBlock } as unknown as ReturnType<typeof getSyncClient>);
  vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({
    max_block_size: 90000,
    protocol_major_ver: prePlutus ? 4 : 11,
    max_block_ex_mem: missing ? undefined : prePlutus ? "0" : "1000",
    max_block_ex_steps: prePlutus ? "0" : "2000",
  }), { status: 200 }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<MemoryRouter><QueryClientProvider client={client}>
      <BlockHeaderVersion hash={hash} slot={42} />
      <BlockCapacity hash={hash} slot={42} epoch={10} />
      <RecentHeaderVersions blocks={[{ hash, slot: 42, height: 1, time: 1000 }]} />
    </QueryClientProvider></MemoryRouter>));
    expect(fetchBlock).toHaveBeenCalledTimes(1);
    expect(container.querySelector(".header-version")?.textContent).toContain(prePlutus ? "4.0" : "11.0");
    const summary = container.querySelector(".block-capacity-summary");
    const meter = (label: string) =>
      container.querySelector(`[role="meter"][aria-label="${label}"]`);
    if (missing) {
      expect(container.querySelector('[aria-label="Block resource capacity"]')).toBeNull();
      expect(summary).toBeNull();
      expect(container.querySelector('[role="meter"]')).toBeNull();
    } else if (prePlutus) {
      expect(summary?.querySelector("strong")?.textContent).toBe("1.0%");
      expect(summary?.hasAttribute("data-full")).toBe(false);
      expect(meter("Execution memory")).toBeNull();
      expect(meter("Body bytes")?.getAttribute("aria-valuenow")).toBe("1");
    } else {
      expect(summary?.hasAttribute("data-full")).toBe(true);
      expect(summary?.querySelector("strong")?.textContent).toBe("100.0%");
      expect(meter("Execution memory")?.getAttribute("aria-valuenow")).toBe("100");
      expect(meter("Body bytes")?.getAttribute("aria-valuenow")).toBe("1");
    }
  } finally {
    await act(async () => root.unmount());
    client.clear();
    container.remove();
  }
});
