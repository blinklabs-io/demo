import { useState } from "react";
import { Core } from "@blaze-cardano/sdk";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DINGO_NETWORK } from "../../lib/dingo/config";
import { blockfrostFetch } from "../../lib/dingo/blockfrost";
import { bodegaQuote, readBodegaMarkets, readBodegaTitles, readBodegaWinner } from "../../lib/bodega/read";
import { BodegaSubmissionUnknown, prepareBodegaAction, submitBodegaAction, type BodegaAction } from "../../lib/bodega/transactions";
import { useWalletStore } from "../../stores/walletStore";
import { Link } from "../NetworkLink";
import { MarketAsset, MarketLoading } from "./assets";
import { MarketConfirmation, MarketTransaction } from "./MarketTransaction";
import { marketAmount } from "./amounts";
import "./markets.css";

export function BodegaMarket() {
  return DINGO_NETWORK.id === "mainnet" ? <BodegaMainnet /> :
    <section className="market-hero"><div><h1>Bodega on Mainnet</h1><Link to="/wallet/bodega?network=mainnet">Open Mainnet markets</Link></div></section>;
}

function BodegaMainnet() {
  const wallet = useWalletStore();
  const client = useQueryClient();
  const [selected, setSelected] = useState("");
  const [mode, setMode] = useState<BodegaAction["kind"]>("buy");
  const [outcome, setOutcome] = useState<0 | 1>(0);
  const [quantity, setQuantity] = useState("1");
  const [result, setResult] = useState({ hash: "", unknown: false });
  const tracking = { hash: result.hash, unknown: result.unknown, submitted: (hash: string) => setResult({ hash, unknown: false }), trackUnknown: (hash: string) => setResult({ hash, unknown: true }) };
  const catalog = useQuery({
    queryKey: ["dingo", "markets", "bodega"],
    queryFn: ({ signal }) => readBodegaMarkets(signal),
    staleTime: 30000,
    refetchInterval: 30000,
    retry: false,
  });
  const markets = catalog.data ?? [];
  const titles = useQuery({ queryKey: ["dingo", "markets", "bodega", "titles", markets.map((item) => item.infoPoint).join(",")], queryFn: ({ signal }) => readBodegaTitles(markets, signal), enabled: !!markets.length, staleTime: 300000, retry: false });
  const tip = useQuery({ queryKey: ["dingo", "markets", "bodega", "tip"], queryFn: ({ signal }) => blockfrostFetch<{ time: number }>("/api/v0/blocks/latest", { signal }), staleTime: 30000, refetchInterval: 30000, retry: false });
  const now = tip.data ? tip.data.time * 1000 : 0;
  const market = markets.find((item) => item.key === selected) ?? markets[0];
  const resolution = useQuery({
    queryKey: ["dingo", "markets", "bodega", "winner", market?.key, market?.oracleAsset],
    queryFn: ({ signal }) => readBodegaWinner(market!, signal),
    enabled: !!market,
    staleTime: 30000,
    refetchInterval: 30000,
    retry: false,
  });
  const winner = resolution.data;
  const side = mode === "claim" ? winner : outcome;
  const asset = market && side !== null && side !== undefined
    ? market.sharePolicy + Core.toHex(new TextEncoder().encode(market.outcomes[side]))
    : "";
  const owned = wallet.tokens.find((token) => token.assetId === asset)?.quantity ?? 0n;
  let action: BodegaAction | undefined;
  let price = 0n;
  let amount = 0n;
  let error = "";
  try {
    if (!/^\d{1,18}$/.test(quantity.trim())) throw new Error("Enter a whole number of shares.");
    amount = BigInt(quantity.trim());
    if (amount <= 0n) throw new Error("Enter at least one share.");
    if (side === null || side === undefined || !market) throw new Error("Choose an outcome with an available market.");
    if (market.paymentAsset !== "lovelace") throw new Error("Only ADA denominated Bodega markets can be traded here.");
    if (mode !== "claim") price = bodegaQuote(market, side, amount, mode);
    action = { kind: mode, key: market.key, infoPoint: market.infoPoint, predictionPoint: market.predictionPoint, outcome: side, quantity: amount, displayedPrice: price };
    if (mode !== "buy" && owned < amount) error = "The wallet holds fewer shares of this outcome.";
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "Enter valid trade terms.";
  }
  const baseCost = price * amount;
  const fee = market ? baseCost * (market.adminFee + 200n) / 10000n : 0n;
  const ready = !!action && !error && !resolution.error && !resolution.isPending && !!now &&
    (mode === "claim" ? winner !== null && winner !== undefined && market!.deadline <= now :
      winner === null && market!.deadline > now);
  return <div className="markets-page">
    <MarketConfirmation tracking={tracking} />
    <header className="market-hero"><div><h1>Bodega prediction markets on Mainnet</h1><p>Explore current market state, trade outcome shares, and submit winning shares for a batcher processed reward claim.</p><div className="market-source"><a href="https://v3.bodegamarket.io/" target="_blank" rel="noopener noreferrer">Official Bodega app ↗</a></div></div></header>
    <div className="market-layout">
      <section className="market-catalog">
        <div className="market-toolbar"><h2>On-chain markets</h2><button onClick={() => { void client.invalidateQueries({ queryKey: ["dingo", "markets", "bodega"] }); }}>Refresh</button></div>
        {!catalog.data && <MarketLoading error={catalog.error} retry={() => void catalog.refetch()} />}
        {catalog.error && catalog.data && <p role="alert">Refresh failed: {catalog.error.message}</p>}
        <div className="market-grid">{markets.map((item) => <button className={`market-card${item.key === market?.key ? " selected" : ""}`} aria-pressed={item.key === market?.key} key={item.key} onClick={() => { setSelected(item.key); setQuantity("1"); setMode(item.deadline > now ? "buy" : "claim"); }}><strong>{titles.data?.titles[item.key] || item.name}</strong><small>{item.name}</small><small>{item.deadline > now ? "Closes" : "Closed"} {new Date(item.deadline).toLocaleString()}</small></button>)}</div>
        {!!titles.data?.errors.length && <details><summary>{titles.data.errors.length} market titles unavailable</summary>{titles.data.errors.map((message) => <p key={message}>{message}</p>)}</details>}
        {tip.error && <p role="alert">Chain time unavailable: {tip.error.message}</p>}
        {catalog.data && !markets.length && <p>No Bodega V3 market outputs are currently available.</p>}
      </section>
      <section className="market-form">
        {market ? <>
          <h2>{titles.data?.titles[market.key] || market.name}</h2>
          <p>On-chain identifier: <code style={{ overflowWrap: "anywhere" }}>{market.name} · {market.key}</code></p>
          <p>Market deadline: {new Date(market.deadline).toLocaleString()}</p>
          <p>Payment asset: <MarketAsset unit={market.paymentAsset} /></p>
          <div className="market-quote"><small>Current outcome prices</small><p>{market.outcomes[0]}: {(Number(market.prices[0]) / 10000).toFixed(2)}%</p><p>{market.outcomes[1]}: {(Number(market.prices[1]) / 10000).toFixed(2)}%</p><p>{market.shares[0].toLocaleString()} / {market.shares[1].toLocaleString()} shares in market state</p><p>{marketAmount(market.predictionCoin, "lovelace")} at the prediction contract</p></div>
          <p><Link to={`/explorer/tx/${market.infoPoint.split("#")[0]}`}>Inspect market configuration</Link> · <Link to={`/explorer/tx/${market.predictionPoint.split("#")[0]}`}>Inspect market state</Link></p>
          <nav className="market-mode" aria-label="Bodega action"><button aria-pressed={mode === "buy"} onClick={() => setMode("buy")}>Buy shares</button><button aria-pressed={mode === "sell"} onClick={() => setMode("sell")}>Sell shares</button><button aria-pressed={mode === "claim"} onClick={() => setMode("claim")}>Claim winnings</button></nav>
          {resolution.error ? <p role="alert">{resolution.error.message}</p> : resolution.isPending ? <MarketLoading retry={() => void resolution.refetch()} /> : winner === null || winner === undefined ? <p>The oracle has not named a winning outcome.</p> : <p>Oracle winner: {market.outcomes[winner]}</p>}
          {mode !== "claim" && <fieldset><legend>Outcome</legend><label><input type="radio" name="bodega-outcome" checked={outcome === 0} onChange={() => setOutcome(0)} /> {market.outcomes[0]}</label><label><input type="radio" name="bodega-outcome" checked={outcome === 1} onChange={() => setOutcome(1)} /> {market.outcomes[1]}</label></fieldset>}
          {mode !== "buy" && side !== null && side !== undefined && <p>Your wallet holds {owned.toLocaleString()} {market.outcomes[side]} shares.</p>}
          <label>Shares to {mode === "claim" ? "claim" : mode}<input inputMode="numeric" pattern="[0-9]+" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
          {action && mode === "buy" && <div className="market-quote"><small>Buy order</small><p>{marketAmount(price, "lovelace")} per share</p><p>{marketAmount(baseCost, "lovelace")} for shares · {marketAmount(fee, "lovelace")} fees</p><strong>{marketAmount(baseCost + fee + market.envelope + 700000n, "lovelace")} to the position contract</strong></div>}
          {action && mode === "sell" && <div className="market-quote"><small>Sell order</small><p>{marketAmount(price, "lovelace")} per share</p><p>Estimated payment after fees: {marketAmount(baseCost - fee, "lovelace")}</p><strong>{amount.toLocaleString()} shares and {marketAmount(market.envelope + 700000n, "lovelace")} to the position contract</strong></div>}
          {mode === "claim" && <p>A claim locks the winning shares and {marketAmount(market.envelope + 700000n, "lovelace")} at the position contract.</p>}
          {mode !== "claim" && <p>Prices come from the latest market state. A licensed batcher processes orders later; market movement can prevent an order from filling at its quoted price.</p>}
          {error && !resolution.isPending && <p role="alert">{error}</p>}
          <MarketTransaction draftKey={JSON.stringify([market.key, market.infoPoint, market.predictionPoint, mode, side, quantity, price.toString()])} ready={ready} title={`Review Bodega ${mode} transaction`} tracking={tracking} submissionIdOnError={(cause) => cause instanceof BodegaSubmissionUnknown ? cause.hash : undefined} prepare={async (api, guard) => {
            if (!action) throw new Error("Choose a valid Bodega action.");
            try {
              return await prepareBodegaAction(api, action, guard);
            } catch (cause) {
              void client.invalidateQueries({ queryKey: ["dingo", "markets", "bodega"] });
              throw cause;
            }
          }} submit={(draft, api, guard) => submitBodegaAction(api, draft, guard)} />
        </> : <p>Select a market to inspect its on-chain state.</p>}
      </section>
    </div>
  </div>;
}
