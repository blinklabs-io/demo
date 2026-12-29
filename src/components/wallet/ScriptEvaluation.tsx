import { useState } from "react";
import { Core } from "@blaze-cardano/sdk";
import { CardanoSubmitClient } from "@utxorpc/sdk";
import { DINGO_CONFIG } from "../../lib/dingo/config";
import { hexToBytes } from "../../lib/dingo/utxorpc/bytes";

type Entry = { msg: string };
type Evaluation = { errors: Entry[]; traces: Entry[]; redeemers: number; complete: boolean };

export function ScriptEvaluation({ tx }: { tx: Core.Transaction }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);

  async function evaluate() {
    setBusy(true);
    setError("");
    setEvaluation(null);
    try {
      const client = new CardanoSubmitClient({ uri: DINGO_CONFIG.utxorpcUrl });
      const report = (await client.evalTx(hexToBytes(tx.toCbor()))).report?.chain;
      if (report?.case !== "cardano") throw new Error("Dingo returned no Cardano evaluation report.");
      const originals = tx.witnessSet().redeemers()?.values() ?? [];
      const results = report.value.redeemers;
      const complete = results.length === originals.length && originals.every((redeemer) => {
        const matches = results.filter((result) =>
          result.purpose === redeemer.tag() + 1 && BigInt(result.index) === redeemer.index()
        );
        const units = matches[0]?.exUnits;
        return matches.length === 1 && !!units && units.memory >= 0n && units.steps >= 0n;
      });
      setEvaluation({
        errors: report.value.errors,
        traces: report.value.traces,
        redeemers: results.length,
        complete,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Script evaluation failed.");
    } finally {
      setBusy(false);
    }
  }

  const entries = evaluation?.traces.slice(0, 50) ?? [];
  return <div className="mt-4 rounded-md border border-slate-700 p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><strong>Script evaluation</strong><p className="tool-help">Check this transaction against the selected Dingo network without submitting it.</p></div>
      <button type="button" disabled={busy} onClick={() => void evaluate()} className="experience-primary disabled:opacity-60">{busy ? "Evaluating…" : "Evaluate scripts"}</button>
    </div>
    {error && <p role="alert" className="tool-error">{error}</p>}
    {evaluation && <div role="status" className="mt-3 text-sm">
      <p>{evaluation.errors.length ? `${evaluation.errors.length} evaluation error(s)` : !evaluation.complete ? "Dingo did not evaluate every redeemer." : `${evaluation.redeemers} redeemer(s) evaluated successfully`}</p>
      {evaluation.errors.map((entry, index) => <p key={index} className="tool-error">{entry.msg}</p>)}
      <details open={evaluation.errors.length > 0} className="mt-3">
        <summary>Script traces ({evaluation.traces.length})</summary>
        {entries.length ? <ol className="mt-2 max-h-64 list-decimal overflow-auto pl-6 font-mono text-xs">
          {entries.map((entry, index) => <li key={index}>{entry.msg}</li>)}
        </ol> : <p className="tool-help">No trace messages were emitted.</p>}
        {evaluation.traces.length > entries.length && <p className="tool-help">Showing the first {entries.length} trace messages.</p>}
      </details>
    </div>}
  </div>;
}
