import * as Pages from "./routePages";
import {
  createBrowserRouter,
  isRouteErrorResponse,
  useRouteError,
} from "react-router";
import { isChunkLoadFailure } from "./lib/chunkLoadFailure";
import { AppShell } from "./components/layout/AppShell";

// This component is intentionally colocated with the route configuration.
// eslint-disable-next-line react-refresh/only-export-components
function RouteError() {
  const error = useRouteError();
  const chunkFailed = isChunkLoadFailure(error);
  const message = isRouteErrorResponse(error)
    ? `${error.status}: ${error.statusText}`
    : chunkFailed
      ? "The page could not load. Reload to try again."
    : error instanceof Error
      ? error.message
      : "An unexpected error occurred.";

  return (
    <section className="mx-auto max-w-2xl px-4 py-12 text-slate-200">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-slate-400">{message}</p>
      {chunkFailed && <button className="experience-primary mt-4" onClick={() => window.location.reload()}>Reload page</button>}
    </section>
  );
}

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { index: true, element: <Pages.Experiences /> },
          { path: "participate", element: <Pages.Participate /> },
          { path: "explorer", element: <Pages.ExplorerOverview /> },
          { path: "explorer/leios", element: <Pages.LeiosPulse /> },
          { path: "explorer/network", element: <Pages.NetworkDetail /> },
          { path: "explorer/surveys", element: <Pages.Surveys /> },
          { path: "explorer/surveys/new", element: <Pages.SurveyCreate /> },
          { path: "explorer/surveys/:hash/:index", element: <Pages.SurveyDetail /> },
          { path: "explorer/governance", element: <Pages.Governance /> },
          { path: "explorer/proposal/:id", element: <Pages.ProposalDetail /> },
          { path: "explorer/metadata/:label", element: <Pages.MetadataLabel /> },
          { path: "explorer/block/:id", element: <Pages.BlockDetail /> },
          { path: "explorer/tx/:hash", element: <Pages.TxDetail /> },
          { path: "explorer/lookup/:hash", element: <Pages.LookupResolver /> },
          { path: "explorer/mempool", element: <Pages.MempoolFeed /> },
          { path: "explorer/track", element: <Pages.TransactionTracking /> },
          { path: "explorer/track/:hash", element: <Pages.TransactionTracking /> },
          { path: "explorer/address/:address", element: <Pages.AddressDetail /> },
          {
            path: "explorer/account/:stakeAddress",
            element: <Pages.AccountDetail />,
          },
          { path: "explorer/asset/:assetId", element: <Pages.AssetDetail /> },
          { path: "explorer/policy/:policyId", element: <Pages.PolicyDetail /> },
          { path: "explorer/epoch", element: <Pages.EpochDetail /> },
          { path: "explorer/epoch/:epoch", element: <Pages.EpochDetail /> },
          { path: "explorer/pools", element: <Pages.PoolList /> },
          { path: "explorer/handle/:handle", element: <Pages.HandleLookup /> },
          { path: "explorer/pool/:poolId", element: <Pages.PoolDetail /> },
          { path: "explorer/dreps", element: <Pages.DRepList /> },
          { path: "explorer/drep/:drepId", element: <Pages.DRepDetail /> },
          { path: "wallet", element: <Pages.WalletHome /> },
          { path: "wallet/tools", element: <Pages.WalletTools /> },
          { path: "wallet/tools/:tool", element: <Pages.WalletTools /> },
          { path: "wallet/send", element: <Pages.WalletSend /> },
          { path: "wallet/fluidtokens", element: <Pages.FluidTokensMarket /> },
          { path: "wallet/dano", element: <Pages.DanoMarket /> },
          { path: "wallet/indigo", element: <Pages.IndigoMarket /> },
          { path: "wallet/swap", element: <Pages.WalletSwap /> },
          { path: "wallet/bridge", element: <Pages.WalletBridge /> },
          { path: "wallet/splash", element: <Pages.SplashMarket /> },
          { path: "wallet/bodega", element: <Pages.BodegaMarket /> },
          { path: "wallet/muesli", element: <Pages.MuesliMarket /> },
          { path: "wallet/aquarium", element: <Pages.AquariumMarket /> },
          { path: "wallet/snek", element: <Pages.SnekMarket /> },
          { path: "wallet/herd-breaker", element: <Pages.HerdBreakerMarket /> },
          { path: "wallet/markets", element: <Pages.Markets /> },
          { path: "wallet/markets/:tab", element: <Pages.Markets /> },
          { path: "wallet/delegate", element: <Pages.WalletDelegate /> },
          { path: "api", element: <Pages.ApiConsole /> },
          { path: "*", element: <Pages.NotFound /> },
        ],
      },
    ],
  },
]);
