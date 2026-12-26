import { Core } from "@blaze-cardano/sdk";
import { expect, it } from "vitest";
import { encodeAquariumAddress } from "./data";

it("rejects a pointer owner address that the tank datum cannot preserve", () => {
  const owner = Core.Cardano.PointerAddress.fromCredentials(1, { type: Core.CredentialType.KeyHash, hash: Core.Hash28ByteBase16("11".repeat(28)) }, { slot: 123456n, txIndex: Core.Cardano.TxIndex(2), certIndex: Core.Cardano.CertIndex(1) }).toAddress();
  expect(() => encodeAquariumAddress(owner)).toThrow(/base or enterprise/);
});
