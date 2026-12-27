import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DINGO_NETWORK } from "../../lib/dingo/config";
import { SNEK_SELL_ESCROW, type SnekTerms } from "../../lib/snek/data";
import { readSnekOrder, readSnekPoolPage, readSnekWalletOrders } from "../../lib/snek/read";
import { canClearSnekSubmission, clearSnekSubmission, readSnekSubmission } from "../../lib/snek/submission";
import { prepareSnekAction, SnekSubmissionUnknown, submitSnekAction, type SnekAction } from "../../lib/snek/transactions";
import { useWalletStore } from "../../stores/walletStore";
import { Link } from "../NetworkLink";
import { MarketAsset, MarketLoading } from "./assets";
import { marketAmount, rawAmount } from "./amounts";
import { MarketConfirmation, MarketTransaction } from "./MarketTransaction";
import "./markets.css";

function amount(value: bigint, unit: string) { return marketAmount(value, unit) + (unit === "lovelace" ? "" : " base units"); }
function restored(owner: string | null) {
  try {
    const saved = readSnekSubmission(owner);
    return { owner, hash: saved?.hash ?? "", validUntil: saved?.validUntil ?? 0, unknown: !!saved, error: "" };
  } catch (cause) {
    return { owner, hash: "", validUntil: 0, unknown: false, error: cause instanceof Error ? cause.message : "Saved Snek.fun submission is unavailable." };
  }
}
export function SnekMarket() {
  if (DINGO_NETWORK.id !== "mainnet") return <section className="market-hero"><div><h1>Snek.fun on Mainnet</h1><Link to="/wallet/snek?network=mainnet">Open Mainnet orders</Link></div></section>;
  return <SnekMainnet />;
}
function SnekMainnet() {
  const wallet = useWalletStore(), client = useQueryClient();
  const [result, setResult] = useState(() => restored(wallet.changeAddress));
  const [account, setAccount] = useState({ id: wallet.connectionId, address: wallet.changeAddress });
  const [mode, setMode] = useState<"buy" | "sell" | "cancel">("buy");
  const [page, setPage] = useState(1), [poolPoint, setPoolPoint] = useState(""), [orderPoint, setOrderPoint] = useState("");
  const [lookup, setLookup] = useState(""), [amountText, setAmountText] = useState("5"), [minimumText, setMinimumText] = useState("");
  const [orderCursors, setOrderCursors] = useState([""]), [orderPage, setOrderPage] = useState(0);
  if (account.id !== wallet.connectionId || account.address !== wallet.changeAddress) {
    setAccount({ id: wallet.connectionId, address: wallet.changeAddress });
    setOrderCursors([""]); setOrderPage(0); setOrderPoint("");
    const next = restored(wallet.changeAddress);
    // Same session rotating addresses: keep what this session already knows about the record.
    setResult(account.id === wallet.connectionId && next.hash && next.hash === result.hash ? { ...next, unknown: result.unknown } : next);
  }
  const tracking = { hash: result.hash, unknown: result.unknown, submitted: (hash: string) => {
    if (!hash) {
      if (wallet.changeAddress && result.hash) clearSnekSubmission(wallet.changeAddress, result.hash);
      setResult(restored(wallet.changeAddress));
    } else setResult({ ...restored(wallet.changeAddress), hash, unknown: false });
  }, trackUnknown: (hash: string) => setResult({ ...restored(wallet.changeAddress), hash, unknown: true }) };
  const expired = useQuery({
    queryKey: ["dingo", "markets", "snek", "submission-expiry", result.hash, result.validUntil],
    enabled: !!result.hash && result.validUntil > 0,
    retry: false,
    refetchInterval: query => query.state.data === true ? false : 30000,
    queryFn: ({ signal }) => canClearSnekSubmission({ hash: result.hash, validUntil: result.validUntil }, signal),
  });
  const pools = useQuery({ queryKey: ["dingo", "markets", "snek", "pools", page], queryFn: ({ signal }) => readSnekPoolPage(page, signal), staleTime: 30000, refetchInterval: 30000, retry: false });
  const pool = pools.data?.pools.find(item => item.point === poolPoint);
  const selected = useQuery({ queryKey: ["dingo", "markets", "snek", "order", orderPoint], queryFn: ({ signal }) => readSnekOrder(orderPoint, signal), enabled: !!orderPoint, staleTime: 10000, refetchInterval: 30000, retry: false });
  const own = useQuery({ queryKey: ["dingo", "markets", "snek", "wallet", wallet.connectionId, wallet.changeAddress, orderCursors[orderPage]], queryFn: ({ signal }) => readSnekWalletOrders(wallet.walletApi!, wallet.changeAddress!, orderCursors[orderPage], signal), enabled: wallet.status === "connected" && !!wallet.walletApi && !!wallet.changeAddress, staleTime: 30000, refetchInterval: 30000, retry: false });
  let terms: SnekTerms | undefined, action: SnekAction | undefined, error = "";
  if (mode !== "cancel") {
    try {
      if (pool) {
        terms = { kind: mode, token: pool.token, amount: rawAmount(amountText, mode === "buy" ? "lovelace" : pool.token), minimum: rawAmount(minimumText, mode === "buy" ? pool.token : "lovelace"), poolPoint: pool.point };
        action = { kind: "place", terms };
      }
    } catch (cause) { error = cause instanceof Error ? cause.message : "Enter a valid order amount."; }
  } else if (selected.data) action = { kind: "cancel", point: selected.data.point };
  const ready = !!action && !error && !result.error && (mode !== "cancel" || !selected.error);
  return <div className="markets-page">
    <MarketConfirmation tracking={tracking} pendingResetAllowed={expired.data === true} />
    {result.error && <p role="alert">{result.error}</p>}
    <section className="market-hero"><div><h1>Snek.fun orders on Mainnet</h1><p>Browse live bonding-curve pools, place buy or sell orders, and cancel supported pending orders. Snek.fun’s batcher fills orders. Your wallet signs transactions; Dingo supplies chain data, evaluation, and submission.</p><div className="market-source"><a href="https://www.snek.fun/" target="_blank" rel="noreferrer">Official Snek.fun ↗</a><span>Direct Dingo integration</span></div></div></section>
    <nav className="market-mode" aria-label="Snek.fun action"><button aria-pressed={mode === "buy"} onClick={() => setMode("buy")}>Buy</button><button aria-pressed={mode === "sell"} onClick={() => setMode("sell")}>Sell</button><button aria-pressed={mode === "cancel"} onClick={() => setMode("cancel")}>My orders</button></nav>
    <div className="market-layout">
      <section className="market-catalog">
        <div className="market-toolbar"><h2>Live bonding-curve pools</h2><button onClick={() => void client.invalidateQueries({ queryKey: ["dingo", "markets", "snek"] })}>Refresh</button></div>
        {!pools.data && (pools.isPending || pools.error) ? <MarketLoading error={pools.error} retry={() => void pools.refetch()} /> : <>
          {pools.error && <p role="alert">Refresh failed: {pools.error.message}</p>}
          <div className="market-grid">{pools.data?.pools.map(item => <button key={item.point} className={`market-card${poolPoint === item.point ? " selected" : ""}`} aria-pressed={poolPoint === item.point} onClick={() => { setPoolPoint(item.point); if (mode === "cancel") setMode("buy"); }}><span className="market-pair"><MarketAsset unit={item.token} /></span><strong>{amount(item.reserves, "lovelace")} in pool</strong><small>{amount(item.remaining, item.token)} remain on curve</small></button>)}</div>
          {!pools.data?.pools.length && <p>No supported live pools on this page.</p>}
          {!!pools.data?.errors.length && <details><summary>{pools.data.errors.length} unsupported outputs</summary>{pools.data.errors.map(message => <p key={message}>{message}</p>)}</details>}
          <div className="market-actions"><button disabled={page === 1} onClick={() => { setPage(page - 1); setPoolPoint(""); }}>Previous pools</button><span>Page {page}</span><button disabled={!pools.data?.hasNext} onClick={() => { setPage(page + 1); setPoolPoint(""); }}>Next pools</button></div>
        </>}
        <h2>My pending orders</h2>
        {wallet.status !== "connected" ? <p>Connect your wallet to inspect pending orders.</p> : !own.data && (own.isPending || own.error) ? <MarketLoading error={own.error} retry={() => void own.refetch()} /> : <>
          {own.error && <p role="alert">Order refresh failed: {own.error.message}</p>}
          <div className="market-grid">{own.data?.records.map(order => <button key={order.point} className={`market-card${orderPoint === order.point ? " selected" : ""}`} aria-pressed={orderPoint === order.point} onClick={() => { setOrderPoint(order.point); setMode("cancel"); }}><span className="market-pair">{order.kind === "buy" ? "Buy" : "Sell"} <MarketAsset unit={order.token} /></span><strong>{amount(order.amount, order.kind === "buy" ? "lovelace" : order.token)} input</strong><small>Minimum {amount(order.minimum, order.kind === "buy" ? order.token : "lovelace")}</small><small>{new Date(Number(order.deadline)).toLocaleString()} deadline</small></button>)}</div>
          {!own.data?.records.length && <p>No pending orders on this page.</p>}
          {!!own.data?.errors.length && <details><summary>{own.data.errors.length} unsupported outputs</summary>{own.data.errors.map((message, index) => <p key={index}>{message}</p>)}</details>}
          <div className="market-actions"><button disabled={orderPage === 0} onClick={() => setOrderPage(orderPage - 1)}>Previous orders</button><span>Page {orderPage + 1}</span><button disabled={!own.data?.nextToken} onClick={() => { if (own.data?.nextToken) { setOrderCursors([...orderCursors.slice(0, orderPage + 1), own.data.nextToken]); setOrderPage(orderPage + 1); } }}>Next orders</button></div>
        </>}
        <form className="market-form" onSubmit={event => { event.preventDefault(); setOrderPoint(lookup.trim().toLowerCase()); setMode("cancel"); }}><label>Order output reference<input required pattern="[a-fA-F0-9]{64}#[0-9]+" placeholder="Transaction hash#output index" value={lookup} onChange={event => setLookup(event.target.value)} /></label><button type="submit">Load order</button></form>
      </section>
      <section className="market-form">
        {mode === "cancel" ? <><h2>Inspect and cancel</h2>{selected.isFetching && !selected.data && <MarketLoading retry={() => void selected.refetch()} />}{selected.error && <p role="alert">{selected.error.message}</p>}{selected.data ? <><p>{selected.data.kind === "buy" ? "Buy" : "Sell"} <MarketAsset unit={selected.data.token} /> with {amount(selected.data.amount, selected.data.kind === "buy" ? "lovelace" : selected.data.token)} input. Minimum output: {amount(selected.data.minimum, selected.data.kind === "buy" ? selected.data.token : "lovelace")}.</p><p>Escrow: {amount(selected.data.value.coin(), "lovelace")}. Only the owner wallet can cancel this unspent order.</p><Link to={`/explorer/tx/${selected.data.point.slice(0, 64)}`}>Inspect order transaction</Link></> : <p>Choose a pending order or enter its output reference.</p>}</> : <><h2>{mode === "buy" ? "Place a buy order" : "Place a sell order"}</h2>{pool ? <><p><MarketAsset unit={pool.token} /> · {amount(pool.reserves, "lovelace")} in the current pool</p><label>{mode === "buy" ? "ADA input" : "Token input (base units)"}<input inputMode="decimal" value={amountText} onChange={event => setAmountText(event.target.value)} /></label><label>{mode === "buy" ? "Minimum token output (base units)" : "Minimum ADA output"}<input inputMode="decimal" value={minimumText} onChange={event => setMinimumText(event.target.value)} /></label><p>Set the minimum output you will accept. Escrow adds {amount(SNEK_SELL_ESCROW, "lovelace")} for the batcher and return ADA. The order expires after 30 minutes; it can fill only if the batcher meets your minimum.</p></> : <p>Select a live pool to enter an order.</p>}</>}
        {error && <p role="alert">{error}</p>}
        <MarketTransaction draftKey={JSON.stringify([mode, action], (_, value) => typeof value === "bigint" ? String(value) : value)} ready={ready} title="Review Snek.fun transaction" tracking={tracking} submissionIdOnError={cause => cause instanceof SnekSubmissionUnknown ? cause.hash : undefined} prepare={(api, guard) => { if (!action) throw new Error("Select a valid Snek.fun action."); return prepareSnekAction(api, action, guard); }} submit={(draft, api, guard) => submitSnekAction(api, draft, guard)} />
      </section>
    </div>
  </div>;
}
