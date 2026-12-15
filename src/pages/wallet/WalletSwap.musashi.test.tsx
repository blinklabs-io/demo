import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import WalletSwap from "./WalletSwap";
vi.mock("../../components/markets/MinswapMarket", () => ({ MinswapMarket: () => <p>Foreign market</p> }));
vi.mock("../../components/markets/WingRidersMarket", () => ({ WingRidersMarket: () => <p>Foreign market</p> }));
vi.mock("../../lib/dingo/config", () => ({
  DINGO_NETWORK: { id: "musashi", label: "Musashi", networkMagic: 164 },
  DINGO_CONFIG: {
    blockfrostUrl: "https://rest.example",
    utxorpcUrl: "https://rpc.example",
    meshUrl: "https://mesh.example",
  },
}));
it("opens the deployed SundaeSwap V4 market on Musashi", () => {
  const queryClient = new QueryClient();
  const html = renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/wallet/swap?network=musashi&venue=sundae-v3"]}>
        <WalletSwap />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(html).toContain("SundaeSwap <span>V4</span>");
  expect(html).toContain("Cardano Musashi");
  expect(html).toContain("Verified Musashi deployment");
  expect(html).not.toContain("SundaeSwap V3");
  expect(html).not.toContain("Foreign market");
});
