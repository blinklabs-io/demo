import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import Experiences from "./Experiences";

vi.mock("../lib/dingo/config", () => ({
  DINGO_NETWORK: { id: "musashi", label: "Musashi", networkMagic: 164 },
}));
vi.mock("../components/explorer/ChainSnapshot", () => ({
  ChainSnapshot: () => null,
}));
vi.mock("../components/chain/BlockMosaic", () => ({
  BlockMosaic: () => null,
}));
vi.mock("../components/explorer/LeiosPulse", () => ({
  LeiosPulse: () => null,
}));
vi.mock("../components/explorer/LeiosTransactions", () => ({
  LeiosTransactions: () => null,
}));
vi.mock("../lib/dingo/nodeHealth", () => ({
  useNodeHealth: () => ({ data: undefined, error: null, refetch: vi.fn() }),
}));

it("routes Musashi DeFi to the Musashi swap workspace", () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const html = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/?network=musashi"]}>
        <Experiences />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  expect(html).toContain('href="/wallet/swap?network=musashi"');
  expect(html).not.toContain("network=preprod");
});
