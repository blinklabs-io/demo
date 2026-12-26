import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DINGO_NETWORK } from "../../lib/dingo/config";
import { MUESLI_ATTACHED_ADA, validateMuesliTerms, type MuesliTerms } from "../../lib/muesli/data";
import { readMuesliOrder, readMuesliPage } from "../../lib/muesli/read";
import { prepareMuesliAction, submitMuesliAction, type MuesliAction } from "../../lib/muesli/transactions";
import { useWalletStore } from "../../stores/walletStore";
import { Link } from "../NetworkLink";
import { MarketAsset, MarketLoading } from "./assets";
import { marketAmount, marketAssetName, rawAmount } from "./amounts";
import { MarketConfirmation, MarketTransaction } from "./MarketTransaction";
import "./markets.css";

function amount(value: bigint, unit: string) { return marketAmount(value, unit) + (unit === "lovelace" ? "" : " base units"); }
export function MuesliMarket() {
  if (DINGO_NETWORK.id !== "mainnet") return <section className="market-hero"><div><h1>MuesliSwap on Mainnet</h1><Link to="/wallet/muesli?network=mainnet">Open Mainnet orders</Link></div></section>;
  return <MuesliMainnet />;
}
function MuesliMainnet() {
  const wallet = useWalletStore(), client = useQueryClient();
  const [hash, submitted] = useState(""), tracking = { hash, submitted };
  const [mode, setMode] = useState<"create" | "cancel">("create");
  const [page, setPage] = useState(1), [point, setPoint] = useState("");
  const [lookup, setLookup] = useState("");
  const [sell, setSell] = useState("lovelace"), [buy, setBuy] = useState("");
  const [sellText, setSellText] = useState("10"), [buyText, setBuyText] = useState("");
  const [allowPartial, setAllowPartial] = useState(true);
  const catalog = useQuery({ queryKey: ["dingo", "markets", "muesli", page], queryFn: ({ signal }) => readMuesliPage(page, signal), staleTime: 30000, refetchInterval: 30000, retry: false });
  const selected = useQuery({ queryKey: ["dingo", "markets", "muesli", "order", point], queryFn: ({ signal }) => readMuesliOrder(point, signal), enabled: !!point, staleTime: 10000, refetchInterval: 30000, retry: false });
  let terms: MuesliTerms | undefined, action: MuesliAction | undefined, error = "";
  if (mode === "create") {
    try {
      terms = { sell: sell.trim().toLowerCase(), buy: buy.trim().toLowerCase(), sellAmount: rawAmount(sellText, sell.trim().toLowerCase()), buyAmount: rawAmount(buyText, buy.trim().toLowerCase()), allowPartial };
      validateMuesliTerms(terms);
      action = { kind: "create", terms };
    } catch (cause) { error = cause instanceof Error ? cause.message : "Check the order terms."; }
  } else if (selected.data) action = { kind: "cancel", point: selected.data.point };
  const ready = !!action && !error && (mode === "create" || !selected.error);
  return <div className="markets-page">
    <MarketConfirmation tracking={tracking} />
    <section className="market-hero"><div><h1>MuesliSwap limit orders on Mainnet</h1><p>Browse live on-chain orders, place a limit order, or cancel your remaining order. Your wallet signs transactions; Dingo supplies chain data, evaluation, and submission.</p><div className="market-source"><a href="https://www.muesliswap.com/" target="_blank" rel="noreferrer">Official MuesliSwap ↗</a><span>Direct Dingo integration</span></div></div></section>
    <nav className="market-mode" aria-label="MuesliSwap action"><button aria-pressed={mode === "create"} onClick={() => setMode("create")}>Place an order</button><button aria-pressed={mode === "cancel"} onClick={() => setMode("cancel")}>Inspect and cancel</button></nav>
    <div className="market-layout">
      <section className="market-catalog">
        <div className="market-toolbar"><h2>Live order book</h2><button onClick={() => { void client.invalidateQueries({ queryKey: ["dingo", "markets", "muesli"] }); }}>Refresh</button></div>
        {!catalog.data && (catalog.isPending || catalog.error) ? <MarketLoading error={catalog.error} retry={() => void catalog.refetch()} /> : <>
          {catalog.error && <p role="alert">Refresh failed: {catalog.error.message}</p>}
          <div className="market-grid">{catalog.data?.orders.map(order => <button key={order.point} className={`market-card${point === order.point ? " selected" : ""}`} aria-pressed={point === order.point} onClick={() => { setPoint(order.point); setMode("cancel"); }}><span className="market-pair"><MarketAsset unit={order.sell} /> → <MarketAsset unit={order.buy} /></span><strong>{amount(order.remaining, order.sell)} offered</strong><small>Target: {amount(order.buyAmount, order.buy)} · {order.allowPartial ? "Partial fills allowed" : "Whole order only"}</small></button>)}</div>
          {!catalog.data?.orders.length && <p>No decoded orders on this page.</p>}
          {!!catalog.data?.errors.length && <details><summary>{catalog.data.errors.length} unsupported outputs</summary>{catalog.data.errors.map(message => <p key={message}>{message}</p>)}</details>}
          <div className="market-actions"><button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous orders</button><span>Page {page}</span><button disabled={!catalog.data?.hasNext} onClick={() => setPage(page + 1)}>Next orders</button></div>
        </>}
        <form className="market-form" onSubmit={event => { event.preventDefault(); setPoint(lookup.trim().toLowerCase()); setMode("cancel"); }}><label>Order output reference<input required pattern="[a-fA-F0-9]{64}#[0-9]+" placeholder="Transaction hash#output index" value={lookup} onChange={event => setLookup(event.target.value)} /></label><button type="submit">Load order</button></form>
        <p>The book shows 20 on-chain outputs per page. Use an output reference to inspect any unspent Muesli order.</p>
      </section>
      <section className="market-form">
        {mode === "create" ? <>
          <h2>Place a limit order</h2>
          <datalist id="muesli-wallet-assets"><option value="lovelace">ADA</option>{wallet.tokens.map(token => <option key={token.assetId} value={token.assetId}>{marketAssetName(token.assetId)}</option>)}</datalist>
          <label>Asset to sell<input list="muesli-wallet-assets" value={sell} onChange={event => setSell(event.target.value)} /></label>
          <label>Amount to sell<input inputMode="decimal" value={sellText} onChange={event => setSellText(event.target.value)} /></label>
          <label>Asset to receive<input list="muesli-wallet-assets" placeholder="lovelace or policy ID + hexadecimal name" value={buy} onChange={event => setBuy(event.target.value)} /></label>
          <label>Minimum to receive<input inputMode="decimal" value={buyText} onChange={event => setBuyText(event.target.value)} /></label>
          <label><input type="checkbox" checked={allowPartial} onChange={event => setAllowPartial(event.target.checked)} /> Allow partial fills</label>
          <p>ADA uses six decimals. Enter native tokens in whole base units. Matching is done by external matchmakers when they accept your price.</p>
          {terms && <div className="market-quote"><small>Order terms</small><strong>{amount(terms.sellAmount, terms.sell)} → at least {amount(terms.buyAmount, terms.buy)}</strong><p>ADA attached to the order: {amount(MUESLI_ATTACHED_ADA, "lovelace")}. The attached ADA can pay matchmaker costs; cancellation returns the remaining output value.</p></div>}
        </> : <>
          <h2>Inspect and cancel</h2>
          {selected.isFetching && !selected.data && <MarketLoading retry={() => void selected.refetch()} />}
          {selected.error && <p role="alert">{selected.error.message}</p>}
          {selected.data ? <><span className="market-pair"><MarketAsset unit={selected.data.sell} /> → <MarketAsset unit={selected.data.buy} /></span><p>{amount(selected.data.remaining, selected.data.sell)} still offered. Stored target: {amount(selected.data.buyAmount, selected.data.buy)}.</p><p>Attached ADA: {amount(selected.data.attachedAda, "lovelace")}. {selected.data.allowPartial ? "Partial fills allowed." : "Whole order only."}</p><p>Connected wallet can cancel only if it holds the order's payment signing key. Cancellation returns its entire current output value to this wallet.</p><div className="market-actions"><Link to={`/explorer/tx/${selected.data.point.slice(0, 64)}`}>Inspect transaction</Link></div></> : <p>Choose an order or enter an output reference.</p>}
        </>}
        {error && <p role="alert">{error}</p>}
        <MarketTransaction draftKey={JSON.stringify([mode, action], (_, value) => typeof value === "bigint" ? String(value) : value)} ready={ready} title="Review MuesliSwap transaction" tracking={tracking} prepare={(api, guard) => { if (!action) throw new Error("Enter valid MuesliSwap order terms."); return prepareMuesliAction(api, action, guard); }} submit={(draft, api, guard) => submitMuesliAction(api, draft, guard)} />
      </section>
    </div>
  </div>;
}
