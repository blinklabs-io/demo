import { isKupoReadPath, kupoFetch, readKupoPayload } from "../lib/dingo/kupo";
import { DINGO_NETWORK } from "../lib/dingo/config";
import { PageIntro } from "../components/explorer/Visuals";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  blockfrostFetchResponse,
  BlockfrostError,
} from "../lib/dingo/blockfrost";
import { DINGO_CONFIG } from "../lib/dingo/config";
import { Panel } from "../components/explorer/Panel";

type ApiTarget = "blockfrost" | "mesh" | "kupo";

interface EndpointPreset {
  label: string;
  path: string;
  body?: string;
  // Fills in a path that depends on chain state when the preset is chosen.
  resolvePath?: (signal: AbortSignal) => Promise<string>;
}

// How many blocks back from the tip to look for one carrying a transaction.
const RECENT_TRANSACTION_BLOCKS = 20;

async function readBlockfrostJson<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await blockfrostFetchResponse(path, { method: "GET", signal });
  if (!response.ok) throw new Error(`Dingo returned ${response.status} for ${path}.`);
  return (await response.json()) as T;
}

// Every wildcard match pattern makes Dingo scan the whole UTxO set before the
// first record, which takes tens of seconds on mainnet. A transaction-scoped
// pattern is answered from an index, so the preset names the outputs of the
// newest transaction instead.
async function recentTransactionMatchesPath(signal: AbortSignal): Promise<string> {
  let block = "latest";
  for (let i = 0; i < RECENT_TRANSACTION_BLOCKS; i++) {
    const txs = await readBlockfrostJson<string[]>(`/api/v0/blocks/${block}/txs?count=1&order=desc`, signal);
    if (txs.length > 0) return `/matches/*@${txs[0]}`;
    const info = await readBlockfrostJson<{ previous_block: string | null }>(`/api/v0/blocks/${block}`, signal);
    if (!info.previous_block) break;
    block = info.previous_block;
  }
  throw new Error(`No transaction in the newest ${RECENT_TRANSACTION_BLOCKS} blocks.`);
}

const KUPO_PRESETS: EndpointPreset[] = [
  { label: "Kupo index health", path: "/health" },
  { label: "Recent checkpoints", path: "/checkpoints" },
  { label: "Indexed patterns", path: "/patterns" },
  { label: "Outputs of the latest transaction", path: "/matches/*@{latest transaction}", resolvePath: recentTransactionMatchesPath },
];
const BLOCKFROST_PRESETS: EndpointPreset[] = [
  { label: "Health", path: "/health" },
  { label: "Latest block", path: "/api/v0/blocks/latest" },
  { label: "Network supply and stake", path: "/api/v0/network" },
  { label: "Genesis", path: "/api/v0/genesis" },
  { label: "Current epoch", path: "/api/v0/epochs/latest" },
  { label: "Protocol parameters", path: "/api/v0/epochs/latest/parameters" },
  { label: "Network eras", path: "/api/v0/network/eras" },
  {
    label: "DReps",
    path: "/api/v0/governance/dreps?page=1&count=20&order_by=amount",
  },
  {
    label: "Governance proposals",
    path: "/api/v0/governance/proposals?page=1&count=20&order=desc",
  },
  { label: "Constitutional committee", path: "/api/v0/governance/committee" },
  {
    label: "Committee votes",
    path: "/api/v0/governance/committee/votes?page=1&count=20&order=desc",
  },
  { label: "Assets", path: "/api/v0/assets?page=1&count=20&order=desc" },
  { label: "Scripts", path: "/api/v0/scripts?page=1&count=20&order=desc" },
  {
    label: "Blockfrost mempool",
    path: "/api/v0/mempool?page=1&count=20&order=desc",
  },
  {
    label: "Latest block transaction CBOR",
    path: "/api/v0/blocks/latest/txs/cbor?page=1&count=20",
  },
  {
    label: "Retired pools",
    path: "/api/v0/pools/retired?page=1&count=20&order=desc",
  },
  {
    label: "Metadata label 674",
    path: "/api/v0/metadata/txs/labels/674?page=1&count=20",
  },
];

const SELECTED_NETWORK = JSON.stringify(
  { network_identifier: { blockchain: "cardano", network: DINGO_NETWORK.id } },
  null,
  2,
);

const MESH_PRESETS: EndpointPreset[] = [
  { label: "Network list", path: "/network/list", body: "{}" },
  { label: "Network options", path: "/network/options", body: SELECTED_NETWORK },
  { label: "Network status", path: "/network/status", body: SELECTED_NETWORK },
  { label: "Mempool", path: "/mempool", body: SELECTED_NETWORK },
];

const MESH_READ_PATHS = new Set([
  "/network/list",
  "/network/options",
  "/network/status",
  "/block",
  "/block/transaction",
  "/account/balance",
  "/account/coins",
  "/mempool",
  "/mempool/transaction",
]);

type ConsoleResult = {
  status: number;
  duration: number;
  body: string;
  isJson: boolean;
};

function isSafePath(path: string, target: ApiTarget): boolean {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) {
    return false;
  }
  if (target === "kupo") return isKupoReadPath(path);
  if (target === "mesh" && !MESH_READ_PATHS.has(path)) return false;

  try {
    const base = new URL(
      target === "mesh" ? DINGO_CONFIG.meshUrl : DINGO_CONFIG.blockfrostUrl,
    );
    return new URL(path, base).origin === base.origin;
  } catch {
    return false;
  }
}

function formatErrorBody(body: unknown): string {
  if (body instanceof Error) return body.message;
  if (typeof body === "string") return body;
  try {
    return JSON.stringify(body, null, 2) ?? String(body);
  } catch {
    return String(body);
  }
}

async function readResponseBody(response: Response): Promise<{
  body: string;
  isJson: boolean;
}> {
  const text = await response.text();
  if (!text) return { body: "", isJson: false };

  try {
    return { body: JSON.stringify(JSON.parse(text), null, 2), isJson: true };
  } catch {
    return { body: text, isJson: false };
  }
}

export default function ApiConsole() {
  const [target, setTarget] = useState<ApiTarget>("blockfrost");
  const [path, setPath] = useState(BLOCKFROST_PRESETS[0].path);
  const [body, setBody] = useState("{}");
  const [result, setResult] = useState<ConsoleResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resolvedPreset, setResolvedPreset] = useState<{ label: string; path: string } | null>(null);
  const generation = useRef(0);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => {
    generation.current++;
    pending.current?.abort();
  }, []);

  function editRequest(update: () => void) {
    generation.current++;
    pending.current?.abort();
    pending.current = null;
    setLoading(false);
    setResult(null);
    setError(null);
    update();
  }
  async function resolvePreset(preset: EndpointPreset) {
    const controller = new AbortController();
    pending.current = controller;
    const requestGeneration = generation.current;
    setResolvedPreset({ label: preset.label, path: "" });
    setLoading(true);
    try {
      const resolved = await preset.resolvePath!(controller.signal);
      if (generation.current !== requestGeneration) return;
      setResolvedPreset({ label: preset.label, path: resolved });
      setPath(resolved);
    } catch (cause) {
      if (generation.current !== requestGeneration) return;
      // Leaving the selector on the failed preset would make re-selecting it a no-op, so it could not be retried.
      setResolvedPreset(null);
      setError(cause instanceof Error ? cause.message : "Could not fill in the preset.");
    } finally {
      if (generation.current === requestGeneration) {
        pending.current = null;
        setLoading(false);
      }
    }
  }

  const presets = target === "mesh" ? MESH_PRESETS : target === "kupo" ? KUPO_PRESETS : BLOCKFROST_PRESETS;
  const baseUrl =
    target === "mesh" ? DINGO_CONFIG.meshUrl : target === "kupo" ? DINGO_CONFIG.kupoUrl : DINGO_CONFIG.blockfrostUrl;

  function changeTarget(nextTarget: ApiTarget) {
    editRequest(() => setTarget(nextTarget));
    const nextPresets =
      nextTarget === "mesh" ? MESH_PRESETS : nextTarget === "kupo" ? KUPO_PRESETS : BLOCKFROST_PRESETS;
    setPath(nextPresets[0].path);
    setBody(nextPresets[0].body ?? "{}");
    setResult(null);
    setError(null);
  }

  async function execute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const requestedPath = path.trim();
    if (!isSafePath(requestedPath, target)) {
      setResult(null);
      setError(
        target === "mesh"
          ? "Choose one of the supported read-only Mesh endpoints."
          : "Enter a relative API path beginning with /; absolute URLs are not allowed.",
      );
      return;
    }

    let requestBody: string | undefined;
    if (target === "mesh") {
      try {
        const parsedBody: unknown = JSON.parse(body);
        if (
          parsedBody === null ||
          typeof parsedBody !== "object" ||
          Array.isArray(parsedBody)
        ) {
          throw new Error("Mesh requests must be JSON objects.");
        }
        requestBody = JSON.stringify(parsedBody);
      } catch {
        setResult(null);
        setError("Mesh requests need a valid JSON object.");
        return;
      }
    }

    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const requestGeneration = ++generation.current;
    const isCurrent = () => generation.current === requestGeneration;
    setLoading(true);
    setError(null);
    setResult(null);
    const startedAt = performance.now();
    let receivedStatus = 0;

    try {
      let response: Response;
      if (target === "blockfrost") {
        response = await blockfrostFetchResponse(requestedPath, {
          method: "GET",
          signal: controller.signal,
        });
      } else if (target === "kupo") {
        response = await kupoFetch(requestedPath, controller.signal);
      } else {
        response = await fetch(`${DINGO_CONFIG.meshUrl}${requestedPath}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: requestBody,
          signal: controller.signal,
        });
      }
      receivedStatus = response.status;
      const responseBody = target === "kupo" ? await readKupoPayload(response, controller.signal).then(payload => ({ body: JSON.stringify(payload.data, null, 2) + (payload.truncated ? "\n\nPreview limited to 20 records; narrow the query." : ""), isJson: !payload.truncated })) : await readResponseBody(response);
      if (!isCurrent()) return;
      setResult({
        status: response.status,
        duration: Math.round(performance.now() - startedAt),
        ...responseBody,
      });
      if (!response.ok) {
        setError(
          `Dingo ${target === "mesh" ? "Mesh" : target === "kupo" ? "Kupo" : "Blockfrost-compatible"} API returned ${response.status}.`,
        );
      }
    } catch (cause) {
      if (!isCurrent()) return;
      const message =
        cause instanceof Error ? cause.message : "The request failed.";
      setError(message);
      const errorBody =
        cause instanceof BlockfrostError ? cause.body : undefined;
      const status =
        cause && typeof cause === "object" && "status" in cause
          ? Number(cause.status)
          : receivedStatus;
      setResult({
        status,
        duration: Math.round(performance.now() - startedAt),
        body: errorBody === undefined ? "" : formatErrorBody(errorBody),
        isJson: errorBody !== undefined && typeof errorBody !== "string",
      });
    } finally {
      if (isCurrent()) {
        pending.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <div className="api-console-grid">
      <div className="api-console-heading">
        <PageIntro
          title="API playground"
          detail="Explore the APIs powering every view in this demo."
        />
      </div>

      <Panel title="Request">
        <form onSubmit={execute} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="api-target"
              className="mb-2 block text-sm font-medium text-slate-300"
            >
              API
            </label>
            <select
              id="api-target"
              value={target}
              onChange={(event) =>
                changeTarget(event.target.value as ApiTarget)
              }
              className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
            >
              <option value="blockfrost">
                Blockfrost-compatible REST · GET
              </option>
              <option value="mesh">Mesh / Rosetta · read-only POST</option>
              <option value="kupo">Kupo · read-only GET</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="api-endpoint"
              className="mb-2 block text-sm font-medium text-slate-300"
            >
              Endpoint path
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="api-endpoint"
                value={path}
                onChange={(event) => editRequest(() => setPath(event.target.value))}
                className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-sky-500"
                inputMode="url"
                spellCheck={false}
                aria-describedby="api-endpoint-help"
              />
              <button
                type="submit"
                disabled={loading}
                className="experience-primary disabled:cursor-wait disabled:opacity-60"
              >
                {loading
                  ? "Loading…"
                  : target === "mesh"
                    ? "Execute POST"
                    : "Execute GET"}
              </button>
            </div>
            <p id="api-endpoint-help" className="mt-2 text-xs text-slate-500">
              Requests go to {baseUrl}.
            </p>
          </div>

          {target === "mesh" && (
            <div>
              <label
                htmlFor="mesh-request"
                className="mb-2 block text-sm font-medium text-slate-300"
              >
                JSON request
              </label>
              <textarea
                id="mesh-request"
                value={body}
                onChange={(event) => editRequest(() => setBody(event.target.value))}
                rows={7}
                spellCheck={false}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
              />
            </div>
          )}

          <div>
            <span className="mb-2 block text-xs text-slate-500">
              Read-only presets
            </span>
            <select
              aria-label="Endpoint presets"
              value={presets.find((preset) => preset.path === path || (resolvedPreset?.label === preset.label && resolvedPreset.path === path))?.label ?? ""}
              onChange={(event) => {
                const preset = presets.find(
                  (preset) => preset.label === event.target.value,
                );
                if (preset) {
                  editRequest(() => {
                    // A resolvable preset's path is a placeholder that Kupo would accept as a pattern, so it never becomes the request path.
                    setPath(preset.resolvePath ? "" : preset.path);
                    setBody(preset.body ?? "{}");
                  });
                  if (preset.resolvePath) void resolvePreset(preset);
                }
              }}
              className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-slate-100"
            >
              <option value="" disabled>
                Custom endpoint
              </option>
              {presets.map((preset) => (
                <option key={preset.label} value={preset.label}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>
        </form>
      </Panel>

      <Panel title="Response">
        {loading && (
          <p className="text-sm text-slate-400" role="status">
            Requesting {path.trim()}…
          </p>
        )}
        {!loading && !result && !error && (
          <p className="panel-empty">
            Choose an endpoint and run the request. The response appears here.
          </p>
        )}
        {(result || error) && (
          <>
            <div
              className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-400"
              aria-live="polite"
            >
              <span>
                Status:{" "}
                <strong
                  className={
                    result?.status && result.status < 400
                      ? "text-emerald-300"
                      : "text-rose-300"
                  }
                >
                  {result?.status || "—"}
                </strong>
              </span>
              <span>
                Duration:{" "}
                <strong className="text-slate-200">
                  {result?.duration ?? "—"} ms
                </strong>
              </span>
            </div>
            {error && (
              <p className="mb-3 text-sm text-rose-300" role="alert">
                {error}
              </p>
            )}
            {result?.body && (
              <pre className="max-h-[32rem] overflow-auto rounded-md border border-slate-800 bg-slate-950 p-3 text-xs leading-relaxed text-slate-300">
                <code>{result.body}</code>
              </pre>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}
