import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  vi.resetModules();
});
afterEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.resetModules();
});
it("defaults fresh browser sessions to Mainnet and stays immutable per page", async () => {
  const { DINGO_NETWORK } = await import("./config");
  expect(DINGO_NETWORK).toEqual({
    id: "mainnet",
    label: "Mainnet",
    networkMagic: 764824073,
  });
  localStorage.setItem("dingo.network", "preprod");
  expect(DINGO_NETWORK.id).toBe("mainnet");
});
it("selects Preprod endpoints and network magic without borrowing Preview overrides", async () => {
  localStorage.setItem("dingo.network", "preprod");
  vi.stubEnv("VITE_DINGO_BLOCKFROST_URL", "https://preview.invalid");
  const { DINGO_NETWORK, DINGO_CONFIG } = await import("./config");
  expect(DINGO_NETWORK).toEqual({
    id: "preprod",
    label: "Preprod",
    networkMagic: 1,
  });
  expect(DINGO_CONFIG.blockfrostUrl).toBe(
    "https://dingo.preprod.blinklabs.cloud",
  );
  expect(DINGO_CONFIG.utxorpcUrl).toBe(
    "https://dingo.preprod.blinklabs.cloud:9090",
  );
  expect(DINGO_CONFIG.meshUrl).toBe(
    "https://dingo.preprod.blinklabs.cloud:8080",
  );
});
it("honors separate Preprod overrides", async () => {
  localStorage.setItem("dingo.network", "preprod");
  vi.stubEnv("VITE_DINGO_PREPROD_BLOCKFROST_URL", "https://rest.invalid/");
  vi.stubEnv("VITE_DINGO_PREPROD_UTXORPC_URL", "https://rpc.invalid/");
  vi.stubEnv("VITE_DINGO_PREPROD_MESH_URL", "https://mesh.invalid/");
  vi.stubEnv("VITE_DINGO_PREPROD_KUPO_URL", "https://kupo.invalid/");
  vi.stubEnv("VITE_DINGO_PREPROD_OGMIOS_URL", "https://ogmios.invalid/");
  const { DINGO_CONFIG } = await import("./config");
  expect(DINGO_CONFIG).toEqual({
    blockfrostUrl: "https://rest.invalid",
    utxorpcUrl: "https://rpc.invalid",
    meshUrl: "https://mesh.invalid",
    kupoUrl: "https://kupo.invalid",
    ogmiosUrl: "https://ogmios.invalid",
  });
});
it("rejects an invalid persisted selection instead of silently selecting another chain", async () => {
  localStorage.setItem("dingo.network", "unknown");
  await expect(import("./config")).rejects.toThrow(
    "Unsupported saved Dingo network",
  );
});

it("uses explicit Preprod URL context before a conflicting saved selection", async () => {
  localStorage.setItem("dingo.network", "preview");
  window.history.replaceState(null, "", "/explorer/tx/shared?network=preprod");
  const { DINGO_NETWORK, DINGO_CONFIG } = await import("./config");
  expect(DINGO_NETWORK.networkMagic).toBe(1);
  expect(DINGO_CONFIG.blockfrostUrl).toContain("preprod");
  expect(fetch).not.toHaveBeenCalled();
});
it.each(["unknown", "", "preview&network=preprod"])(
  "rejects invalid URL network %s despite valid saved context",
  async (value) => {
    localStorage.setItem("dingo.network", "preview");
    window.history.replaceState(null, "", `/explorer?network=${value}`);
    await expect(import("./config")).rejects.toThrow(
      "valid network in the URL",
    );
  },
);

it("selects Musashi independently of Preview and Preprod overrides", async () => {
  window.history.replaceState(null, "", "/explorer/leios?network=musashi");
  vi.stubEnv("VITE_DINGO_BLOCKFROST_URL", "https://preview.invalid");
  vi.stubEnv("VITE_DINGO_PREPROD_BLOCKFROST_URL", "https://preprod.invalid");
  const { DINGO_NETWORK, DINGO_CONFIG } = await import("./config");
  expect(DINGO_NETWORK).toEqual({
    id: "musashi",
    label: "Musashi",
    networkMagic: 164,
  });
  expect(DINGO_CONFIG.blockfrostUrl).toBe(
    "https://dingo.musashi.blinklabs.cloud",
  );
  expect(DINGO_CONFIG.utxorpcUrl).toBe(
    "https://dingo.musashi.blinklabs.cloud:9090",
  );
  expect(DINGO_CONFIG.meshUrl).toBe(
    "https://dingo.musashi.blinklabs.cloud:8080",
  );
});
it("honors independent Musashi endpoint overrides", async () => {
  window.history.replaceState(null, "", "/explorer/leios?network=musashi");
  vi.stubEnv(
    "VITE_DINGO_MUSASHI_BLOCKFROST_URL",
    "https://musashi-rest.invalid/",
  );
  vi.stubEnv("VITE_DINGO_MUSASHI_UTXORPC_URL", "https://musashi-rpc.invalid/");
  vi.stubEnv("VITE_DINGO_MUSASHI_MESH_URL", "https://musashi-mesh.invalid/");
  vi.stubEnv("VITE_DINGO_MUSASHI_KUPO_URL", "https://musashi-kupo.invalid/");
  vi.stubEnv("VITE_DINGO_MUSASHI_OGMIOS_URL", "https://musashi-ogmios.invalid/");
  const { DINGO_CONFIG } = await import("./config");
  expect(DINGO_CONFIG).toEqual({
    blockfrostUrl: "https://musashi-rest.invalid",
    utxorpcUrl: "https://musashi-rpc.invalid",
    meshUrl: "https://musashi-mesh.invalid",
    kupoUrl: "https://musashi-kupo.invalid",
    ogmiosUrl: "https://musashi-ogmios.invalid",
  });
});

it.each([
  ["mainnet", "MAINNET", 764824073],
  ["dijkstra", "DIJKSTRA", 6],
  ["quantum-dingo", "QUANTUM_DINGO", 165],
  ["prime-testnet", "PRIME_TESTNET", 3311],
  ["prime-mainnet", "PRIME_MAINNET", 764824073],
] as const)("isolates %s defaults and all endpoint overrides", async (id, prefix, magic) => {
  window.history.replaceState(null, "", `/explorer?network=${id}`);
  vi.stubEnv("VITE_DINGO_BLOCKFROST_URL", "https://preview.invalid");
  vi.stubEnv("VITE_DINGO_MUSASHI_BLOCKFROST_URL", "https://musashi.invalid");
  vi.stubEnv("VITE_DINGO_PREPROD_BLOCKFROST_URL", "https://preprod-rest.invalid");
  vi.stubEnv("VITE_DINGO_PREPROD_UTXORPC_URL", "https://preprod-rpc.invalid");
  vi.stubEnv("VITE_DINGO_PREPROD_MESH_URL", "https://preprod-mesh.invalid");
  const config = await import("./config");
  expect(config.DINGO_NETWORK.networkMagic).toBe(magic);
  expect(config.DINGO_CONFIG).toEqual({ blockfrostUrl: `https://dingo.${id}.blinklabs.cloud`, utxorpcUrl: `https://dingo.${id}.blinklabs.cloud:9090`, meshUrl: `https://dingo.${id}.blinklabs.cloud:8080`, kupoUrl: `https://dingo.${id}.blinklabs.cloud:1442`, ogmiosUrl: `https://dingo.${id}.blinklabs.cloud:1337` });
  vi.stubEnv(`VITE_DINGO_${prefix}_BLOCKFROST_URL`, "https://rest.invalid/");
  vi.stubEnv(`VITE_DINGO_${prefix}_UTXORPC_URL`, "https://rpc.invalid/");
  vi.stubEnv(`VITE_DINGO_${prefix}_MESH_URL`, "https://mesh.invalid/");
  vi.stubEnv(`VITE_DINGO_${prefix}_KUPO_URL`, "https://kupo.invalid/");
  vi.stubEnv(`VITE_DINGO_${prefix}_OGMIOS_URL`, "https://ogmios.invalid/");
  vi.resetModules();
  expect((await import("./config")).DINGO_CONFIG).toEqual({ blockfrostUrl: "https://rest.invalid", utxorpcUrl: "https://rpc.invalid", meshUrl: "https://mesh.invalid", kupoUrl: "https://kupo.invalid", ogmiosUrl: "https://ogmios.invalid" });
});

it("uses hosted Mainnet APIs and permits explicit self-hosted Kupo overrides",async()=>{
 const config=await import("./config");expect(config.DINGO_CONFIG).toEqual({blockfrostUrl:"https://dingo.mainnet.blinklabs.cloud",utxorpcUrl:"https://dingo.mainnet.blinklabs.cloud:9090",meshUrl:"https://dingo.mainnet.blinklabs.cloud:8080",kupoUrl:"https://dingo.mainnet.blinklabs.cloud:1442",ogmiosUrl:"https://dingo.mainnet.blinklabs.cloud:1337"});
 vi.stubEnv("VITE_DINGO_MAINNET_KUPO_URL","http://127.0.0.1:1442/");vi.resetModules();expect((await import("./config")).DINGO_CONFIG.kupoUrl).toBe("http://127.0.0.1:1442");
});
