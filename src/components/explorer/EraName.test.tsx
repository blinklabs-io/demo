import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { eraNameFromProtocol } from "../../lib/dingo/networkNames";
import { EraName } from "./EraName";

afterEach(() => notifyManager.setScheduler((callback) => setTimeout(callback, 0)));

const preprodEras = [
  { start: { epoch: 0 }, end: { epoch: 4 }, parameters: { slot_length: 20, epoch_length: 21600 } },
  { start: { epoch: 4 }, end: null, parameters: { slot_length: 1, epoch_length: 432000 } },
];

async function renderEra(epoch: number, eras: unknown[], protocolMajor?: number) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith("/network/eras")) return new Response(JSON.stringify(eras), { status: 200 });
    return protocolMajor === undefined
      ? new Response('{"message":"No protocol parameters"}', { status: 404 })
      : new Response(JSON.stringify({ protocol_major_ver: protocolMajor }), { status: 200 });
  });
  const container = document.createElement("div");
  const root = createRoot(container);
  notifyManager.setScheduler(queueMicrotask);
  try {
    await act(async () => root.render(<QueryClientProvider client={client}><EraName epoch={epoch} /></QueryClientProvider>));
    await vi.waitFor(() => expect(client.isFetching()).toBe(0));
    await act(async () => {});
    return { text: container.textContent };
  } finally {
    await act(async () => root.unmount());
    client.clear();
  }
}

it("identifies Byron from the era timing window even though protocol parameters are unavailable", async () => {
  const first = await renderEra(0, preprodEras);
  const last = await renderEra(3, preprodEras);
  const unknown = await renderEra(0, []);
  expect(first.text).toBeTruthy();
  expect(last.text).toBe(first.text);
  expect(first.text).not.toBe(unknown.text);
});

it.each([[4, 2], [5, 3]])("maps the protocol major version for epoch %i after the Byron window", async (epoch, major) => {
  const byron = await renderEra(0, preprodEras);
  const shelley = await renderEra(epoch, preprodEras, major);
  expect(shelley.text).toBe(eraNameFromProtocol(major));
  expect(shelley.text).not.toBe(byron.text);
});

it("does not infer Byron from a missing parameter response without Byron timing", async () => {
  const byron = await renderEra(0, preprodEras);
  const unavailable = await renderEra(0, []);
  expect(unavailable.text).toBeTruthy();
  expect(unavailable.text).not.toBe(byron.text);
});
