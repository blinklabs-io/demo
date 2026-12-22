import { expect, it } from "vitest";
import { isChunkLoadFailure } from "./chunkLoadFailure";

it.each([
  "Failed to fetch dynamically imported module: /assets/a.js",
  "Importing a module script failed.",
  "error loading dynamically imported module",
  "Unable to preload CSS for /assets/wallet-swap.css",
])("treats %s as a chunk load failure", (message) => {
  expect(isChunkLoadFailure(new Error(message))).toBe(true);
});

it("does not classify other errors or non-errors", () => {
  expect(isChunkLoadFailure(new Error("Unexpected token"))).toBe(false);
  expect(isChunkLoadFailure("Unable to preload CSS for x")).toBe(false);
});
