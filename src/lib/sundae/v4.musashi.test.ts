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
    pool: "907aea972cc4ffc9fb8e762f924fdfc1e35167679a7cfc0a3c26c417",
    order: "5cb938952c1ff5dfe561fda868457334af6a2d6afb1e3bba780e0cc2",
    settings: "8a5905f083c5b840e58c99641c96c3633e27011f313072bb84b0b107",
    settingsPolicy:
      "259abcecf728bba9a92f0d10e3a7818c40fbb3b8310c68b5b4d1004d",
    poolPolicy:
      "1ee3de994ccc37911e5b46bb6317089aebd5c41d5f5cadf2ed8b8b06",
    basic: "86623dbeddaa4465eaf71d9307c87ecfbeac85e7e1bec2bf2501b4df",
    fee: "1154e15458e45415e071559a6474a7442ec85ac7cc92a366f55e7014",
    constantProduct:
      "52632b6a310514f3fc33c33554a9152b8a88ae5bf49f9ad127a3c3d9",
    constantSum:
      "08aae2f035054b597a9e1e02eed3cddd0f97c3444e71d54b7715c807",
    stableswap: "510e92f2984ba9cfc66be12719422a9731a6fd6bed4306aeccf7d92d",
    feeToken:
      "003331dc3030c5a26bad0f2b97144dcd9967b704dfa0a447e7f54c5a3b19196c",
  });
  expect(MUSASHI_SUNDAE_V4_REFERENCES.map(([key, , hash]) => [key, hash]))
    .toEqual([
      [
        "order.spend",
        "b1661f6fbd2b689172390a66b122be1a15a576eb083ba0ba2195ffc5c6daaa85",
      ],
      [
        "basic_order.withdraw",
        "9437ada386ef2db3d3355dc9ff28605cbbba59ed90be8d6b8ebc6b2bc309d17c",
      ],
      [
        "fee_constraint.withdraw",
        "6f2ea43f348986de85388f300f8f431bf8074d0817dac6dd0ee5cc9f18152b39",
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
