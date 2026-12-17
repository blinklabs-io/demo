import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import Experiences from "./Experiences";

const network = vi.hoisted(() => ({
  id: "musashi",
  label: "Musashi",
  networkMagic: 164,
}));
vi.mock("../lib/dingo/config", () => ({ DINGO_NETWORK: network }));
vi.mock("../components/explorer/ChainSnapshot", () => ({
  ChainSnapshot: () => null,
}));
vi.mock("../components/chain/BlockMosaic", () => ({
  BlockMosaic: () => null,
}));
vi.mock("../components/explorer/LeiosPulse", () => ({
  LeiosPulse: ({ embedded = false }: { embedded?: boolean }) => (
    <i data-leios-pulse={embedded ? "embedded" : "page"} />
  ),
}));
vi.mock("../components/explorer/LeiosTransactions", () => ({
  LeiosTransactions: () => null,
}));
vi.mock("../lib/dingo/nodeHealth", () => ({
  useNodeHealth: () => ({ data: undefined, error: null, refetch: vi.fn() }),
}));

function renderExperiences(entry: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Experiences />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it("embeds the Leios activity panel on Musashi Discover", () => {
  const html = renderExperiences("/?network=musashi");
  expect(html).toContain('data-leios-pulse="embedded"');
  expect(html).not.toContain('data-leios-pulse="page"');
});

it("omits the Leios activity panel outside Musashi", () => {
  Object.assign(network, { id: "preprod", label: "Preprod", networkMagic: 1 });
  try {
    expect(renderExperiences("/?network=preprod")).not.toContain("data-leios-pulse");
  } finally {
    Object.assign(network, { id: "musashi", label: "Musashi", networkMagic: 164 });
  }
});

it("routes Musashi DeFi to the Musashi swap workspace", () => {
  const html = renderExperiences("/?network=musashi");
  expect(html).toContain('href="/wallet/swap?network=musashi"');
  expect(html).not.toContain("network=preprod");
});
