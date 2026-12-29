import { useMemo, useState } from "react";
import { Core } from "@blaze-cardano/sdk";
import { useQuery } from "@tanstack/react-query";
import { Link } from "../NetworkLink";
import { UtxoConstellation } from "../chain/UtxoConstellation";
import { marketAmount } from "./amounts";
import { MarketAsset, MarketLoading } from "./assets";
import {
  MUSASHI_GRAVITY_POOLS,
  readMusashiGravityPool,
} from "../../lib/gravity/musashi";
import "./markets.css";

export function GravityMusashiMarket() {
  const [selected, setSelected] = useState(0);
  const [outputPage, setOutputPage] = useState(1);
  const pool = MUSASHI_GRAVITY_POOLS[selected];
  const composition = useQuery({
    queryKey: ["dingo", "markets", "gravity", "musashi", pool.address, outputPage],
    queryFn: ({ signal }) => readMusashiGravityPool(pool, outputPage, signal),
    staleTime: 30000,
    retry: false,
  });
  const outputs = useMemo(
    () => composition.data?.outputs.map((row) => {
      const lovelace = row.amount.find((amount) => amount.unit === "lovelace");
      const tokens = new Map(
        row.amount
          .filter((amount) => amount.unit !== "lovelace")
          .map((amount) => [Core.AssetId(amount.unit), BigInt(amount.quantity)]),
      );
      return new Core.TransactionUnspentOutput(
        new Core.TransactionInput(Core.TransactionId(row.tx_hash), BigInt(row.output_index)),
        new Core.TransactionOutput(
          Core.Address.fromBech32(row.address),
          new Core.Value(BigInt(lovelace?.quantity ?? "0"), tokens),
        ),
      );
    }) ?? [],
    [composition.data],
  );
  return (
    <div className="markets-page">
      <section className="market-hero">
        <div>
          <h1>Gravity DEX on Musashi</h1>
          <p>Inspect the five pool contracts Gravity exercised on the Leios testnet. Holdings and outputs come from Musashi Dingo.</p>
          <div className="market-source">
            <span>Musashi · Leios</span>
            <Link to="/explorer/block/14665">See the 160-swap block</Link>
            <a href="https://gravitydex.app/" target="_blank" rel="noopener noreferrer">Official Gravity site ↗</a>
          </div>
        </div>
      </section>
      <nav className="market-mode" aria-label="Gravity Musashi pool">
        {MUSASHI_GRAVITY_POOLS.map((candidate, index) => (
          <button
            key={candidate.address}
            aria-pressed={selected === index}
            onClick={() => { setSelected(index); setOutputPage(1); }}
          >{candidate.label}</button>
        ))}
      </nav>
      <section className="market-catalog">
        <div className="market-toolbar">
          <h2><MarketAsset unit={pool.assetA} /> / <MarketAsset unit={pool.assetB} /></h2>
          <button onClick={() => void composition.refetch()}>Refresh outputs</button>
        </div>
        {composition.isPending || composition.error ? (
          <MarketLoading error={composition.error} retry={() => void composition.refetch()} />
        ) : (
          <>
            {outputs.length > 0 ? <UtxoConstellation outputs={outputs} inspectOnly /> : <p className="market-help">No current position outputs were found for this pool.</p>}
            <div className="market-terms">
              {[pool.assetA, pool.assetB].map((asset) => (
                <div key={asset}>
                  <small>Loaded <MarketAsset unit={asset} /> holdings</small>
                  <strong>{marketAmount(composition.data.holdings.get(asset) ?? 0n, asset)}</strong>
                </div>
              ))}
            </div>
            <p className="market-help">{composition.data.outputs.length} pool outputs on this page. Holdings include locked amounts and are not a swap quote or immediately available liquidity.</p>
          </>
        )}
        <div className="market-pagination">
          <button disabled={outputPage === 1} onClick={() => setOutputPage((page) => page - 1)}>← Previous outputs</button>
          <span>Output page {outputPage}</span>
          <button disabled={!composition.data?.partial || !!composition.error} onClick={() => setOutputPage((page) => page + 1)}>Next outputs</button>
        </div>
        <p><Link to={`/explorer/address/${pool.address}`}>Inspect pool contract address</Link></p>
      </section>
    </div>
  );
}
