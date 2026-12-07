import { Core } from "@blaze-cardano/sdk";

// UTxO RPC native_bytes contains the hard-fork envelope [era tag, block].
// Return the embedded bytes verbatim so hashes still cover the native header.
export function unwrapNativeBlock(bytes: Uint8Array): Uint8Array {
  const reader = new Core.CborReader(Core.HexBlob.fromBytes(bytes));
  if (reader.readStartArray() !== 2)
    throw new Error("Invalid native block envelope.");
  reader.readUInt();
  if (reader.peekState() !== Core.CborReaderState.StartArray)
    throw new Error("Invalid native block body.");
  const block = reader.readEncodedValue();
  reader.readEndArray();
  if (reader.peekState() !== Core.CborReaderState.Finished)
    throw new Error("Trailing native block data.");
  return block;
}
