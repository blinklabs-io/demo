import { describe, expect, it, vi } from "vitest";
import { BlockfrostError, blockfrostFetch } from "./blockfrost";

function mockFetch(response: Response) {
  global.fetch = vi.fn().mockResolvedValue(response);
}

describe("blockfrostFetch", () => {
  it("returns parsed JSON on a successful response", async () => {
    mockFetch(new Response(JSON.stringify({ is_healthy: true })));

    const result = await blockfrostFetch<{ is_healthy: boolean }>("/health");
    expect(result).toEqual({ is_healthy: true });
  });

  it("throws a BlockfrostError with the status and path on a non-ok response", async () => {
    mockFetch(
      new Response(JSON.stringify({ error: "Not Found" }), { status: 404 }),
    );

    await expect(blockfrostFetch("/api/v0/blocks/999")).rejects.toMatchObject({
      status: 404,
      path: "/api/v0/blocks/999",
      body: { error: "Not Found" },
    });
  });

  it("is a BlockfrostError instance so callers can distinguish it from other errors", async () => {
    mockFetch(new Response("{}", { status: 500 }));

    await expect(blockfrostFetch("/api/v0/network")).rejects.toBeInstanceOf(
      BlockfrostError,
    );
  });

  it("wraps a network failure (e.g. connection refused) in a BlockfrostError with status 0", async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await blockfrostFetch("/health").catch((err) => err);
    expect(error).toBeInstanceOf(BlockfrostError);
    expect((error as BlockfrostError).status).toBe(0);
    expect((error as BlockfrostError).message).toMatch(/Could not reach Dingo/);
    expect((error as BlockfrostError).body).toBeUndefined();
    expect((error as BlockfrostError).cause).toBeInstanceOf(TypeError);
  });

  it("preserves a non-JSON error body without throwing a secondary error", async () => {
    mockFetch(new Response("upstream unavailable", { status: 502 }));

    await expect(blockfrostFetch("/health")).rejects.toMatchObject({
      status: 502,
      body: "upstream unavailable",
    });
  });
});
it("serializes heavy epoch summaries instead of running their aggregates concurrently", async () => {
  let release!: (response: Response) => void;
  vi.mocked(fetch)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    )
    .mockResolvedValueOnce(new Response("{}"));
  const first = blockfrostFetch("/api/v0/epochs/10");
  const second = blockfrostFetch("/api/v0/epochs/11");
  try {
    await Promise.resolve();
    await Promise.resolve();
    expect(fetch).toHaveBeenCalledTimes(1);
    release(new Response("{}"));
    await Promise.all([first, second]);
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    release(new Response("{}"));
    await Promise.all([first, second]);
  }
});

it("releases a read-lane slot when a queued or an admitted request is aborted", async () => {
  const signals: AbortSignal[] = [];
  vi.mocked(fetch).mockImplementation((_input, init) => {
    const signal = init!.signal!;
    signals.push(signal);
    return new Promise<Response>((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
    );
  });
  const admitted = new AbortController();
  const queued = new AbortController();
  const next = new AbortController();
  const first = blockfrostFetch("/api/v0/governance/dreps/drep1lanea", { signal: admitted.signal });
  const second = blockfrostFetch("/api/v0/governance/dreps/drep1laneb", { signal: queued.signal });
  const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
  try {
    await flush();
    expect(fetch).toHaveBeenCalledTimes(1);
    queued.abort();
    await expect(second).rejects.toMatchObject({ name: "AbortError" });
    const third = blockfrostFetch("/api/v0/governance/dreps/drep1lanec", { signal: next.signal });
    await flush();
    expect(fetch).toHaveBeenCalledTimes(1);
    admitted.abort();
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    await flush();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(vi.mocked(fetch).mock.calls[1][0]).toContain("drep1lanec");
    next.abort();
    await expect(third).rejects.toMatchObject({ name: "AbortError" });
  } finally {
    for (const controller of [admitted, queued, next]) controller.abort();
  }
});
