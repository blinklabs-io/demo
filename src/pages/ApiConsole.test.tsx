import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import ApiConsole from "./ApiConsole";
import { DINGO_CONFIG } from "../lib/dingo/config";

const request = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock("../lib/dingo/blockfrost", () => ({
  blockfrostFetchResponse: request.run,
  BlockfrostError: class extends Error {},
}));

it("ignores a completed response after the request context changes", async () => {
  let finish!: (response: Response) => void;
  request.run.mockImplementation(
    () => new Promise<Response>((resolve) => { finish = resolve; }),
  );
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<ApiConsole />));
    await act(async () => {
      container.querySelector("form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    expect(request.run).toHaveBeenCalledOnce();
    const signal = request.run.mock.calls[0][1].signal as AbortSignal;
    expect(signal.aborted).toBe(false);
    await act(async () => {
      const target = container.querySelector<HTMLSelectElement>("#api-target")!;
      target.value = "mesh";
      target.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(signal.aborted).toBe(true);
    await act(async () => {
      finish(new Response('{"stale-response":true}'));
    });
    expect(container.textContent).not.toContain("stale-response");
    expect(container.querySelector("button[type=submit]")?.textContent).toBe(
      "Execute POST",
    );
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

it("executes bounded read-only Kupo requests and rejects absolute URLs",async()=>{
 const fetch=vi.fn(async()=>new Response('{"connection_status":"connected","version":"test"}',{headers:{"Content-Type":"application/json"}}));vi.stubGlobal("fetch",fetch);const host=document.createElement("div");document.body.append(host);const root=createRoot(host);
 try{
  await act(async()=>root.render(<ApiConsole/>));await act(async()=>{const select=host.querySelector<HTMLSelectElement>("#api-target")!;select.value="kupo";select.dispatchEvent(new Event("change",{bubbles:true}));});await act(async()=>host.querySelector("form")!.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));expect(fetch).toHaveBeenCalledWith(expect.stringContaining(":1442/health"),expect.objectContaining({method:"GET"}));expect(host.textContent).toContain('"connection_status": "connected"');
  await act(async()=>{const input=host.querySelector<HTMLInputElement>("#api-endpoint")!;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,"https://evil.example/health");input.dispatchEvent(new Event("input",{bubbles:true}));});await act(async()=>host.querySelector("form")!.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));expect(fetch).toHaveBeenCalledTimes(1);
 }finally{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});

it("sends only allowed Ogmios query methods to the selected node", async () => {
  const fetchMock = vi.fn(async () => new Response('{"jsonrpc":"2.0","result":{},"id":"demo"}'));
  vi.stubGlobal("fetch", fetchMock);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ApiConsole />));
    await act(async () => {
      const target = host.querySelector<HTMLSelectElement>("#api-target")!;
      target.value = "ogmios";
      target.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(fetchMock).toHaveBeenCalledWith(
      `${DINGO_CONFIG.ogmiosUrl}/`,
      expect.objectContaining({ method: "POST", body: expect.stringContaining("queryNetwork/tip") }),
    );
    await act(async () => {
      const body = host.querySelector<HTMLTextAreaElement>("#api-request")!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(body, '{"jsonrpc":"2.0","method":"submitTransaction","id":"demo"}');
      body.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("rejects an Ogmios method that is not a string", async () => {
  const fetchMock = vi.fn(async () => new Response('{"jsonrpc":"2.0","result":{},"id":"demo"}'));
  vi.stubGlobal("fetch", fetchMock);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ApiConsole />));
    await act(async () => {
      const target = host.querySelector<HTMLSelectElement>("#api-target")!;
      target.value = "ogmios";
      target.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      const body = host.querySelector<HTMLTextAreaElement>("#api-request")!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(body, '{"jsonrpc":"2.0","method":["queryNetwork/tip"],"id":"demo"}');
      body.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("supported read-only JSON-RPC method");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("shows a JSON null Ogmios response without an error", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("null", { headers: { "Content-Type": "application/json" } })));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ApiConsole />));
    await act(async () => {
      const target = host.querySelector<HTMLSelectElement>("#api-target")!;
      target.value = "ogmios";
      target.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(host.querySelector('[aria-live="polite"]')?.textContent).toContain("Status: 200");
    expect(host.querySelector("code")?.textContent).toContain("null");
    expect(host.querySelector('[role="alert"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it.each([503, 200])("preserves HTTP %s when a Kupo response body is invalid", async status => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("", {
    status, headers: { "Content-Type": "application/json" },
  })));
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<ApiConsole />));
    await act(async () => {
      const target = container.querySelector<HTMLSelectElement>("#api-target")!;
      target.value = "kupo";
      target.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      container.querySelector("form")!.dispatchEvent(new Event("submit", {
        bubbles: true, cancelable: true,
      }));
    });
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toContain(`Status: ${status}`);
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});

it("fills the Kupo transaction preset from the newest block with a transaction", async () => {
  const tx = "ab".repeat(32);
  request.run.mockReset();
  request.run.mockImplementation(async (path: string) => {
    if (path === "/api/v0/blocks/latest/txs?count=1&order=desc") return new Response("[]");
    if (path === "/api/v0/blocks/latest") return new Response('{"previous_block":"prev"}');
    if (path === "/api/v0/blocks/prev/txs?count=1&order=desc") return new Response(JSON.stringify([tx]));
    return new Response("{}", { status: 404 });
  });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<ApiConsole />));
    await act(async () => {
      const target = container.querySelector<HTMLSelectElement>("#api-target")!;
      target.value = "kupo";
      target.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const presets = container.querySelector<HTMLSelectElement>('[aria-label="Endpoint presets"]')!;
    expect([...presets.options].map(o => o.textContent)).not.toContain("Recent unspent outputs");
    await act(async () => {
      presets.value = "Outputs of the latest transaction";
      presets.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(container.querySelector<HTMLInputElement>("#api-endpoint")!.value).toBe(`/matches/*@${tx}`);
    expect(presets.value).toBe("Outputs of the latest transaction");
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});

it("leaves the Kupo transaction preset unexecutable when it cannot be filled in", async () => {
  request.run.mockReset();
  request.run.mockImplementation(async () => new Response("{}", { status: 500 }));
  const fetchMock = vi.fn(async () => new Response("[]"));
  vi.stubGlobal("fetch", fetchMock);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<ApiConsole />));
    await act(async () => {
      const target = container.querySelector<HTMLSelectElement>("#api-target")!;
      target.value = "kupo";
      target.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const presets = container.querySelector<HTMLSelectElement>('[aria-label="Endpoint presets"]')!;
    await act(async () => {
      presets.value = "Outputs of the latest transaction";
      presets.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(container.querySelector<HTMLInputElement>("#api-endpoint")!.value).toBe("");
    await act(async () => {
      container.querySelector("form")!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(presets.value).toBe("");
    const tx = "cd".repeat(32);
    request.run.mockImplementation(async (path: string) =>
      path === "/api/v0/blocks/latest/txs?count=1&order=desc"
        ? new Response(JSON.stringify([tx]))
        : new Response("{}", { status: 500 }));
    await act(async () => {
      presets.value = "Outputs of the latest transaction";
      presets.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(container.querySelector<HTMLInputElement>("#api-endpoint")!.value).toBe(`/matches/*@${tx}`);
    expect(presets.value).toBe("Outputs of the latest transaction");
  } finally {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
