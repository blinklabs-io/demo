import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { useTipStore } from "../../stores/tipStore";
import { useNodeHealth } from "../../lib/dingo/nodeHealth";
import { NodeHealthStrip } from "./NodeHealthStrip";
vi.mock("../../lib/dingo/nodeHealth", () => ({
  useNodeHealth: vi.fn(() => ({ isLoading: true, dataUpdatedAt: 0 })),
}));
it("distinguishes rollback reconciliation from first connection while the cleared health record reloads", async () => {
  const previous = useTipStore.getState();
  const client = new QueryClient();
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    vi.mocked(useNodeHealth).mockReturnValue({ isLoading: true, dataUpdatedAt: 0 } as ReturnType<typeof useNodeHealth>);
    useTipStore.setState({ lastAction: null, lastEventAt: null, tip: null });
    await act(async () => root.render(<QueryClientProvider client={client}><NodeHealthStrip /></QueryClientProvider>));
    const connecting = container.textContent;
    expect(container.querySelector('[role="status"]')).toBeNull();
    useTipStore.setState({ lastAction: "undo", lastEventAt: 1, tip: null });
    await act(async () => {});
    expect(container.querySelector('[role="status"]')).not.toBeNull();
    expect(container.textContent).not.toBe(connecting);
  } finally { await act(async () => root.unmount()); useTipStore.setState(previous); client.clear(); }
});

it("keeps health visible alongside failed network verification", async () => {
  const previous = useTipStore.getState();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["dingo", "genesis"], undefined);
  vi.mocked(fetch).mockRejectedValue(new Error("Genesis unavailable"));
  vi.mocked(useNodeHealth).mockReturnValue({ data: { isHealthy: true, tipHeight: 42, tipEpoch: 1, tipTime: 1 }, dataUpdatedAt: Date.now(), isLoading: false } as ReturnType<typeof useNodeHealth>);
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    useTipStore.setState({ lastAction: null, lastEventAt: null, tip: null });
    await act(async () => root.render(<QueryClientProvider client={client}><NodeHealthStrip /></QueryClientProvider>));
    await vi.waitFor(() => expect(client.isFetching()).toBe(0));
    await act(async () => {});
    expect(container.querySelector(".bg-emerald-500")).not.toBeNull();
    expect(container.querySelector('[role="status"]')).not.toBeNull();
    expect(container.querySelector("[title]")?.getAttribute("title")).toContain("42");
  } finally { await act(async () => root.unmount()); useTipStore.setState(previous); client.clear(); }
});
