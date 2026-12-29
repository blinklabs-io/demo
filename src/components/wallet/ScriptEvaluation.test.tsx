import { act } from "react";
import { createRoot } from "react-dom/client";
import { Core } from "@blaze-cardano/sdk";
import { expect, it, vi } from "vitest";
import { ScriptEvaluation } from "./ScriptEvaluation";

const rpc = vi.hoisted(() => ({ evalTx: vi.fn(), submitTx: vi.fn() }));
vi.mock("@utxorpc/sdk", () => ({
  CardanoSubmitClient: class {
    evalTx = rpc.evalTx;
    submitTx = rpc.submitTx;
  },
}));

it("evaluates the imported script transaction without submitting it", async () => {
  rpc.evalTx.mockResolvedValue({ report: { chain: { case: "cardano", value: { errors: [], traces: [], redeemers: [] } } } });
  const tx = Core.Transaction.fromCbor(Core.TxCBOR("84a3008001800200a1058184040000820000f5f6"));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ScriptEvaluation tx={tx} />));
    await act(async () => host.querySelector<HTMLButtonElement>("button")!.click());
    expect(rpc.evalTx).toHaveBeenCalledOnce();
    expect(rpc.submitTx).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Dingo did not evaluate every redeemer.");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
