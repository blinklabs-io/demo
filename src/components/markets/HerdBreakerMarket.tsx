import { useMemo } from "react";
import { Core } from "@blaze-cardano/sdk";
import { useQuery } from "@tanstack/react-query";
import { DINGO_NETWORK } from "../../lib/dingo/config";
import { HERD_POOL_ADDRESS, HERD_USDM, readHerdPool } from "../../lib/herdBreaker/pool";
import { Link } from "../NetworkLink";
import { UtxoConstellation } from "../chain/UtxoConstellation";
import { marketAmount } from "./amounts";
import { MarketLoading } from "./assets";
import "./markets.css";

export function HerdBreakerMarket() {
  const pool = useQuery({
    queryKey: ["dingo", "markets", "herd-breaker", DINGO_NETWORK.id],
    queryFn: ({ signal }) => readHerdPool(signal),
    enabled: DINGO_NETWORK.id === "preprod",
    staleTime: 30000,
    refetchInterval: 30000,
    retry: false,
  });
  const outputs = useMemo(() => {
    const data = pool.data;
    if (!data) return [];
    const row = data.output;
    const tokens = new Map(row.amount.filter((amount) => amount.unit !== "lovelace")
      .map((amount) => [Core.AssetId(amount.unit), BigInt(amount.quantity)]));
    return [new Core.TransactionUnspentOutput(
      new Core.TransactionInput(Core.TransactionId(row.tx_hash), BigInt(row.output_index)),
      new Core.TransactionOutput(Core.Address.fromBech32(row.address),
        new Core.Value(data.holdings.get("lovelace")!, tokens)),
    )];
  }, [pool.data]);
  if (DINGO_NETWORK.id !== "preprod")
    return <section className="market-hero"><h1>Herd Breaker is on Preprod</h1><Link to="/wallet/herd-breaker?network=preprod">Open Preprod pool</Link></section>;
  return <div className="markets-page">
    <section className="market-hero">
      <div>
        <h1>Herd Breaker on Preprod</h1>
        <p>Inspect the live ADA / USDM pool through Dingo. Its contract batches trades and limits each batch's price movement.</p>
        <div className="market-source">
          <span>Preprod</span>
          <a href="https://github.com/Lakshmikanth-3/Herd-Breaker" target="_blank" rel="noopener noreferrer">Herd Breaker source ↗</a>
        </div>
      </div>
    </section>
    <section className="market-catalog">
      <div className="market-toolbar"><h2>ADA / USDM pool</h2><button onClick={() => void pool.refetch()}>Refresh pool</button></div>
      {pool.isPending || pool.error ? <MarketLoading error={pool.error} retry={() => void pool.refetch()} /> : <>
        <div className="market-terms">
          <div><small>ADA held in pool output</small><strong>{marketAmount(pool.data.holdings.get("lovelace")!, "lovelace")}</strong></div>
          <div><small>USDM held in pool output · base units</small><strong>{marketAmount(pool.data.holdings.get(HERD_USDM)!, HERD_USDM)}</strong></div>
        </div>
        <p className="market-help">These are locked output holdings. They are not a swap quote or immediately available liquidity.</p>
        <UtxoConstellation outputs={outputs} inspectOnly />
        <p><Link to={`/explorer/tx/${pool.data.output.tx_hash}`}>Inspect latest pool transaction</Link> · <Link to={`/explorer/address/${HERD_POOL_ADDRESS}`}>Inspect pool contract</Link></p>
      </>}
    </section>
  </div>;
}
