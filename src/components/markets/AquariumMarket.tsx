import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DINGO_NETWORK } from "../../lib/dingo/config";
import { validateAquariumTerms, type AquariumTerms } from "../../lib/aquarium/data";
import { readAquariumPage, readAquariumTank } from "../../lib/aquarium/read";
import { prepareAquariumAction, submitAquariumAction, type AquariumAction } from "../../lib/aquarium/transactions";
import { useWalletStore } from "../../stores/walletStore";
import { Link } from "../NetworkLink";
import { MarketAsset, MarketLoading } from "./assets";
import { marketAmount, marketAssetName, rawAmount } from "./amounts";
import { MarketConfirmation, MarketTransaction } from "./MarketTransaction";
import "./markets.css";

function amount(value: bigint, unit: string) { return marketAmount(value, unit) + (unit === "lovelace" ? "" : " base units"); }
function tankKind(allowed: number, scheduled: bigint) { return scheduled ? "Scheduled tank" : allowed ? "Babel fee tank" : "Unconfigured tank"; }
export function AquariumMarket() {
  if (DINGO_NETWORK.id !== "mainnet") return <section className="market-hero"><div><h1>Aquarium on Mainnet</h1><Link to="/wallet/aquarium?network=mainnet">Open Mainnet tanks</Link></div></section>;
  return <AquariumMainnet />;
}
function AquariumMainnet() {
  const wallet = useWalletStore(), client = useQueryClient();
  const [hash, submitted] = useState(""), tracking = { hash, submitted };
  const [mode, setMode] = useState<"create" | "withdraw">("create");
  const [page, setPage] = useState(1), [point, setPoint] = useState(""), [lookup, setLookup] = useState("");
  const [liquidityText, setLiquidityText] = useState("5"), [token, setToken] = useState(""), [rateText, setRateText] = useState("");
  const catalog = useQuery({ queryKey: ["dingo", "markets", "aquarium", page], queryFn: ({ signal }) => readAquariumPage(page, signal), staleTime: 30000, refetchInterval: 30000, retry: false });
  const selected = useQuery({ queryKey: ["dingo", "markets", "aquarium", "tank", point], queryFn: ({ signal }) => readAquariumTank(point, signal), enabled: !!point, staleTime: 10000, refetchInterval: 30000, retry: false });
  let terms: AquariumTerms | undefined, action: AquariumAction | undefined, error = "";
  if (mode === "create") {
    try {
      terms = { liquidity: rawAmount(liquidityText, "lovelace"), token: token.trim().toLowerCase(), tokenPerAda: rawAmount(rateText, "native-token") };
      validateAquariumTerms(terms);
      action = { kind: "create", terms };
    } catch (cause) { error = cause instanceof Error ? cause.message : "Check the tank terms."; }
  } else if (selected.data) action = { kind: "withdraw", point: selected.data.point };
  return <div className="markets-page">
    <MarketConfirmation tracking={tracking} />
    <section className="market-hero"><div><h1>FluidTokens Aquarium on Mainnet</h1><p>Inspect on-chain tanks, create a static rate Babel fee tank, or withdraw your tank. Your wallet signs; Dingo handles chain reads, evaluation, and submission.</p><div className="market-source"><a href="https://aquarium.fluidtokens.com/" target="_blank" rel="noreferrer">Official Aquarium ↗</a><span>Direct Dingo integration</span></div></div></section>
    <nav className="market-mode" aria-label="Aquarium action"><button aria-pressed={mode === "create"} onClick={() => setMode("create")}>Create a tank</button><button aria-pressed={mode === "withdraw"} onClick={() => setMode("withdraw")}>Inspect and withdraw</button></nav>
    <div className="market-layout">
      <section className="market-catalog">
        <div className="market-toolbar"><h2>Live tanks</h2><button onClick={() => { void client.invalidateQueries({ queryKey: ["dingo", "markets", "aquarium"] }); }}>Refresh</button></div>
        {!catalog.data && (catalog.isPending || catalog.error) ? <MarketLoading error={catalog.error} retry={() => void catalog.refetch()} /> : <>
          {catalog.error && <p role="alert">Refresh failed: {catalog.error.message}</p>}
          <div className="market-grid">{catalog.data?.tanks.map(tank => <button key={tank.point} className={`market-card${point === tank.point ? " selected" : ""}`} aria-pressed={point === tank.point} onClick={() => { setPoint(tank.point); setMode("withdraw"); }}><strong>{amount(tank.liquidity, "lovelace")}</strong><span>{tankKind(tank.allowed.length, tank.scheduled.amount)}</span><small>{tank.scheduled.amount ? `Scheduled: ${amount(tank.scheduled.amount, tank.scheduled.unit)}` : tank.allowed.length ? tank.allowed.map(item => marketAssetName(item.unit)).join(", ") : "Private use"}</small></button>)}</div>
          {!catalog.data?.tanks.length && <p>No decoded tanks on this page.</p>}
          {!!catalog.data?.errors.length && <details><summary>{catalog.data.errors.length} unsupported outputs</summary>{catalog.data.errors.map(message => <p key={message}>{message}</p>)}</details>}
          <div className="market-actions"><button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous tanks</button><span>Page {page}</span><button disabled={!catalog.data?.hasNext} onClick={() => setPage(page + 1)}>Next tanks</button></div>
        </>}
        <form className="market-form" onSubmit={event => { event.preventDefault(); setPoint(lookup.trim().toLowerCase()); setMode("withdraw"); }}><label>Tank output reference<input required pattern="[a-fA-F0-9]{64}#[0-9]+" placeholder="Transaction hash#output index" value={lookup} onChange={event => setLookup(event.target.value)} /></label><button type="submit">Load tank</button></form>
      </section>
      <section className="market-form">
        {mode === "create" ? <>
          <h2>Create a Babel fee tank</h2>
          <p>Offer ADA liquidity in exchange for one native token at a fixed rate. Aquarium validators can draw from the tank when they accept the rate and pay the required token to your wallet.</p>
          <label>ADA liquidity<input inputMode="decimal" value={liquidityText} onChange={event => setLiquidityText(event.target.value)} /></label>
          <datalist id="aquarium-wallet-assets">{wallet.tokens.map(item => <option key={item.assetId} value={item.assetId}>{marketAssetName(item.assetId)}</option>)}</datalist>
          <label>Token to receive<input list="aquarium-wallet-assets" placeholder="Policy ID + hexadecimal asset name" value={token} onChange={event => setToken(event.target.value)} /></label>
          <label>Token base units per 1 ADA<input inputMode="numeric" value={rateText} onChange={event => setRateText(event.target.value)} /></label>
          {terms && <div className="market-quote"><small>Tank terms</small><strong>{amount(terms.liquidity, "lovelace")} offered</strong><p>Static rate: {terms.tokenPerAda.toLocaleString()} {marketAssetName(terms.token)} base units per 1 ADA used. Smaller draws round down to whole base units.</p><p>No whitelist or oracle is configured. Remaining liquidity can be withdrawn by its owner.</p></div>}
        </> : <>
          <h2>Inspect and withdraw</h2>
          {selected.isFetching && !selected.data && <MarketLoading retry={() => void selected.refetch()} />}
          {selected.error && <p role="alert">{selected.error.message}</p>}
          {selected.data ? <><p><strong>{amount(selected.data.liquidity, "lovelace")}</strong> · {tankKind(selected.data.allowed.length, selected.data.scheduled.amount)}</p><p>Owner: <span style={{ overflowWrap: "anywhere" }}>{selected.data.owner.toBech32()}</span></p>{selected.data.allowed.map((item, index) => <p key={index}><MarketAsset unit={item.unit} /> · {item.amount.toLocaleString()}/{item.divider.toLocaleString()} base units per lovelace{item.oracle ? " · oracle priced" : ""}</p>)}{selected.data.assets.map(asset => <p key={asset.unit}>{amount(asset.quantity, asset.unit)} in the tank</p>)}{!!selected.data.whitelist.length && <p>Whitelist: {selected.data.whitelist.length} address(es).</p>}{!!selected.data.scheduled.amount && <p>Scheduled amount: {amount(selected.data.scheduled.amount, selected.data.scheduled.unit)}; reward: {amount(selected.data.reward.amount, selected.data.reward.unit)}.</p>}<p>Withdrawal requires a wallet output at the exact owner address and returns the full current tank value to the connected wallet.</p><div className="market-actions"><Link to={`/explorer/tx/${selected.data.point.slice(0, 64)}`}>Inspect transaction</Link></div></> : <p>Choose a tank or enter an output reference.</p>}
        </>}
        {error && <p role="alert">{error}</p>}
        <MarketTransaction draftKey={JSON.stringify([mode, action], (_, value) => typeof value === "bigint" ? String(value) : value)} ready={!!action && !error && (mode === "create" || !selected.error)} title="Review Aquarium transaction" tracking={tracking} prepare={(api, guard) => { if (!action) throw new Error("Enter valid Aquarium tank terms."); return prepareAquariumAction(api, action, guard); }} submit={(draft, api, guard) => submitAquariumAction(api, draft, guard)} />
      </section>
    </div>
  </div>;
}
