// @vitest-environment node
import { beforeAll, expect, it, vi } from "vitest";
import { Core } from "@blaze-cardano/sdk";
import { AssetAmount } from "@sundaeswap/asset";
import {
  ADA_METADATA,
  DatumBuilderV4,
  EContractVersion,
  EPoolCurve,
} from "@sundaeswap/core";

vi.mock("../dingo/config", () => ({
  DINGO_NETWORK: { id: "musashi", label: "Musashi", networkMagic: 164 },
  DINGO_CONFIG: {
    blockfrostUrl: "https://rest.example",
    utxorpcUrl: "https://rpc.example",
    meshUrl: "https://mesh.example",
    kupoUrl: "https://kupo.example",
  },
}));

import {
  loadV4Pool,
  V4_DEPLOYMENT,
  V4QueryProvider,
  type V4Pool,
} from "./v4";
import { assertSundaeV4Network } from "./protocol";
import { MUSASHI_SUNDAE_V4_REFERENCES } from "./musashi";

beforeAll(async () => {
  await Core.initCrypto();
});

it("selects the official Musashi V4 deployment", () => {
  expect(V4_DEPLOYMENT).toEqual({
    pool: "d7f5a4cf8d68763d23dd7c80de1a066b0951759311ce2a3f86229549",
    order: "7074e9a8d0038e6d83feda216c387ac945cd18c7e972e2fbae561922",
    settings: "ba07bb3dbbb0125fbb0d3b33a34e941104488651dc61785e760acffd",
    settingsPolicy:
      "086e2b20c7fcff8ce7ef27a04d245f18d91c5df2cab4a97ebe37e98d",
    poolPolicy:
      "12b552e4e713c1451657a7e5d51fb43d40aa8ec2dcd1f6ced86704e7",
    basic: "b5d62530a3e7676212968962aed565ec66b8da1f53f2ab9bbbbfcb69",
    fee: "69de4abcbc229433cda0ad1525d57bbbd69c440e7ede14d09610febd",
    constantProduct:
      "1178b68f197b5fb6ce626edda82722d01d05d0fe8f49d54aa0d5ec3b",
    constantSum:
      "cd2d5656f170b6bef6b4c70e5814be21e33161e23bf3b7627fb0c18d",
    stableswap: "",
    feeToken:
      "0020128fca9286ff1fbd16cf4ad458e149d4f67de43eb5a4cf6613d9d8a81aed",
  });
  expect(MUSASHI_SUNDAE_V4_REFERENCES.map(([key, , hash]) => [key, hash]))
    .toEqual([
      [
        "order.spend",
        "f62f8d3c8c9f6ed4b2c92200cce2af751508e0356c0364f36bdee7ee6008bb5b",
      ],
      [
        "basic_order.withdraw",
        "49b7b9b387144ec347a65b2bf19e7af4babdb9b1c596866c0e522892fda1dd21",
      ],
      [
        "fee_constraint.withdraw",
        "329436ece70399f461bcee3b9a3235e0854e2ddd362d62595c7e87747d0b0b01",
      ],
    ]);
  expect(assertSundaeV4Network).not.toThrow();
  const protocol = {
    version: EContractVersion.V4,
    blueprint: { validators: [] },
    references: [],
    settings: [],
  } as ConstructorParameters<typeof V4QueryProvider>[1];
  expect(
    () =>
      new V4QueryProvider(
        {} as ConstructorParameters<typeof V4QueryProvider>[0],
        protocol,
      ),
  ).not.toThrow();
});

function constantProductFixture(
  configCbor = "d8799fd8799f031903e8ffff",
) {
  const ident = "11".repeat(28);
  const token = {
    assetId: `${"22".repeat(28)}.544f4b454e`,
    decimals: 6,
  };
  const commitment = String(Core.blake2b_256(Core.HexBlob(configCbor)));
  const datum = new DatumBuilderV4("preview").buildPoolDatum({
    assets: [
      new AssetAmount(1_000_000_000n, ADA_METADATA),
      new AssetAmount(2_000_000_000n, token),
    ],
    totalLp: 1_000_000n,
    circulatingLp: 1_000_000n,
    premintedLp: 0n,
    identifier: ident,
    actions: [
      { tag: 100n, enabled: true, modules: [V4_DEPLOYMENT.constantProduct] },
    ],
    moduleState: [[V4_DEPLOYMENT.constantProduct, commitment]],
    minSurplus: 5_000_000n,
  });
  const address = Core.addressFromCredential(
    0,
    Core.Credential.fromCore({
      type: Core.CredentialType.ScriptHash,
      hash: Core.Hash28ByteBase16(V4_DEPLOYMENT.pool),
    }),
  );
  const native = new Map([
    [Core.AssetId(token.assetId.replace(".", "")), 2_000_000_000n],
    [
      Core.AssetId(
        V4_DEPLOYMENT.poolPolicy + DatumBuilderV4.cip68Names(ident).nft,
      ),
      1n,
    ],
  ]);
  const poolOutput = new Core.TransactionOutput(
    address,
    new Core.Value(1_005_000_000n, native),
  );
  poolOutput.setDatum(
    Core.Datum.newInlineData(
      Core.PlutusData.fromCbor(Core.HexBlob(datum.inline)),
    ),
  );
  const configOutput = new Core.TransactionOutput(
    address,
    new Core.Value(2_000_000n),
  );
  configOutput.setDatum(
    Core.Datum.newInlineData(
      Core.PlutusData.fromCbor(Core.HexBlob(configCbor)),
    ),
  );
  const input = new Core.TransactionInput(
    Core.TransactionId("aa".repeat(32)),
    0n,
  );
  const body = new Core.TransactionBody(
    Core.CborSet.fromCore([input.toCore()], Core.TransactionInput.fromCore),
    [poolOutput, configOutput],
    0n,
  );
  const tx = new Core.Transaction(body, new Core.TransactionWitnessSet());
  const pool: V4Pool = {
    ident,
    output: {
      address: address.toBech32(),
      tx_hash: String(tx.getId()),
      output_index: 0,
      amount: [],
      inline_datum: datum.inline,
    },
    assets: [ADA_METADATA, token],
    reserves: [1_000_000_000n, 2_000_000_000n],
    curveHash: V4_DEPLOYMENT.constantProduct,
    curveLabel: "Constant product",
    configHashes: new Map([[V4_DEPLOYMENT.constantProduct, commitment]]),
    lp: 1_000_000n,
  };
  return { pool, tx };
}

function dijkstraEnvelope(tx: Core.Transaction) {
  const reader = new Core.CborReader(tx.toCbor());
  expect(reader.readStartArray()).toBe(4);
  const items = Array.from({ length: 4 }, () => reader.readEncodedValue());
  reader.readEndArray();
  const writer = new Core.CborWriter().writeStartArray(4);
  writer.writeEncodedValue(items[0]);
  writer.writeEncodedValue(items[1]);
  writer.writeEncodedValue(items[3]);
  writer.writeEncodedValue(items[2]);
  return writer.encodeAsHex();
}

function mockPoolTransaction(tx: Core.Transaction) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ cbor: dijkstraEnvelope(tx) }), {
      headers: { "Content-Type": "application/json" },
    }),
  );
}

it("quotes a Musashi constant-product pool from its committed fee", async () => {
  const { pool, tx } = constantProductFixture();
  const request = mockPoolTransaction(tx);
  try {
    const loaded = await loadV4Pool(pool);
    expect(loaded.curve).toBe(EPoolCurve.ConstantProduct);
    expect(loaded.currentFee).toBe(0.003);
    expect(loaded.liquidity).toEqual({
      aReserve: 1_000_000_000n,
      bReserve: 2_000_000_000n,
      lpTotal: 1_000_000n,
    });
  } finally {
    request.mockRestore();
  }
});

it("rejects a Musashi constant-product pool with an invalid committed fee", async () => {
  const { pool, tx } = constantProductFixture(
    "d8799fd8799f1903e81903e8ffff",
  );
  const request = mockPoolTransaction(tx);
  try {
    await expect(loadV4Pool(pool)).rejects.toThrow("Invalid V4 curve fee.");
  } finally {
    request.mockRestore();
  }
});

it("does not classify a disabled Musashi pool as stableswap", async () => {
  const { pool } = constantProductFixture();
  pool.curveHash = "";
  const request = vi.spyOn(globalThis, "fetch");
  try {
    await expect(loadV4Pool(pool)).rejects.toThrow(
      "curve module has not been identified",
    );
    expect(request).not.toHaveBeenCalled();
  } finally {
    request.mockRestore();
  }
});
