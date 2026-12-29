# Build with Dingo

A Cardano development and operations workspace powered by Dingo. Explore live
chain state, create and inspect transactions, swap assets and participate in
governance. Shared navigation connects these capabilities, with source you can
reuse and an API playground to inspect their data. Chain data and transaction
services come from Dingo; no external indexer is required.

## Run it

The demo defaults to hosted Dingo APIs for the selected network. Preview uses:

| API                        | Default URL             | Used for                                                                          |
| -------------------------- | ----------------------- | --------------------------------------------------------------------------------- |
| Blockfrost-compatible REST | `https://dingo.preview.blinklabs.cloud` | Explorer data, governance, accounts and UTxOs |
| Mesh / Rosetta | `https://dingo.preview.blinklabs.cloud:8080` | Historical balances and read-only Rosetta queries |
| UTxO RPC | `https://dingo.preview.blinklabs.cloud:9090` | Block headers, transaction building/submission, mempool and live tip |
| Kupo | `https://dingo.preview.blinklabs.cloud:1442` | Indexed output matches, checkpoints, datums, scripts and metadata |
| Ogmios JSON-RPC | `https://dingo.preview.blinklabs.cloud:1337` | Read-only network and ledger queries in the API playground |

Kupo uses Dingo's API storage and indexing backend. Its health view reports the
API version and most recent indexed checkpoint. A connected service alone does
not establish that indexing has reached the chain tip.

Then run:

```sh
npm install
npm run dev
```

Set these Vite variables at build or dev-server startup to use other Dingo
endpoints:

```sh
VITE_DINGO_BLOCKFROST_URL=https://blockfrost.example \
VITE_DINGO_MESH_URL=https://mesh.example \
VITE_DINGO_UTXORPC_URL=https://utxorpc.example \
VITE_DINGO_KUPO_URL=https://kupo.example:1442 \
VITE_DINGO_OGMIOS_URL=https://ogmios.example:1337 \
npm run dev
```

For a local Dingo instance, enable API storage and the Blockfrost, Mesh,
UTxO RPC, Kupo, and Ogmios API plugins, then override all five Preview URLs:

```sh
VITE_DINGO_BLOCKFROST_URL=http://127.0.0.1:3000 \
VITE_DINGO_MESH_URL=http://127.0.0.1:8080 \
VITE_DINGO_UTXORPC_URL=http://127.0.0.1:9090 \
VITE_DINGO_KUPO_URL=http://127.0.0.1:1442 \
VITE_DINGO_OGMIOS_URL=http://127.0.0.1:1337 \
npm run dev
```

The URLs must point to the API roots (without a trailing slash). Configure
Dingo’s CORS allowlist for the exact browser origin when the site and node use
different origins. The explorer’s index-dependent pages need Dingo `api`
storage mode. Wallet send and swap pages submit transactions to the selected
node. Connect a wallet configured for the selected network before signing.

## Network selection

Fresh sessions start on Mainnet. Choose Mainnet, Preview, Preprod, Musashi,
Quantum Dingo, Dijkstra, Prime Testnet, or Prime Mainnet in the header. Shared links include
the network (for example, `?network=dijkstra` or `?network=prime-mainnet`),
which takes precedence over a saved choice. Explicit network links work when
browser storage is blocked. Switching disconnects the wallet, clears drafts and
transient chain data, and reloads the current tool or a safe list view for the
new network. Safe ticker filters and page anchors survive; old-network
delegation and entity prefills are discarded. Wallet connections are always
explicit.

The existing `VITE_DINGO_*_URL` settings configure Preview. Other networks use
`VITE_DINGO_<NETWORK>_<API>_URL`, where `<NETWORK>` is `MAINNET`, `PREPROD`,
`MUSASHI`, `QUANTUM_DINGO`, `DIJKSTRA`, `PRIME_TESTNET`, or `PRIME_MAINNET`, and `<API>` is
`BLOCKFROST`, `MESH`, `UTXORPC`, `KUPO`, or `OGMIOS`. Each API must serve the selected
network. SundaeSwap V3 uses separate verified Mainnet and Preview deployments;
V4 additionally uses its verified Musashi deployment. Other creation and
participation tools use the selected network.
CIP-30 reports only mainnet versus testnet, so transaction review and signing
additionally require the actual spending and collateral inputs to be unspent on
the selected Dingo chain.

Quantum Dingo is the post-quantum prototype testnet (magic 165). Its default
Blockfrost, Mesh, UTxO RPC, Kupo, and Ogmios endpoints follow the same
`dingo.quantum-dingo.blinklabs.cloud` host and ports as the other hosted networks.
The [faucet and wallet setup](https://quantum-dingo.uplc.dev/) provide test ADA
and CIP-0206 wallet instructions. Its Discover view highlights the prototype's
post-quantum signatures, block production, leader proofs, and governance keys.
[Desktop](docs/screenshots/quantum-dingo-desktop.png) ·
[Mobile](docs/screenshots/quantum-dingo-mobile.png). The transaction inspector
decodes Dijkstra blocks and shows post-quantum witnesses:
[Transaction desktop](docs/screenshots/quantum-dingo-transaction-desktop.png) ·
[Transaction mobile](docs/screenshots/quantum-dingo-transaction-mobile.png).
The Discover hero shows recent blocks on
[desktop](docs/screenshots/quantum-hero-desktop.png) and
[mobile](docs/screenshots/quantum-hero-mobile.png).

## Indexed output history

Address and asset views include output history backed by the Kupo API. Open
an address or asset and select **Show output history** to:

- Inspect unspent, spent, or all indexed outputs with transaction and address
  links and exact native/token quantities.
- Filter older results using their creation slot.
- Resolve the datum CBOR and reference script attached to an output.

The API playground offers read-only Kupo GET presets for health, checkpoints,
indexed patterns, and output matches. Custom paths support address, asset
(`policy_id.asset_name`), credential (`payment/delegation`), output reference
(`output_index@transaction_id`), datum, script, and metadata queries. These views do not
change indexing patterns, delete matches, or submit transactions. Kupo streams
matches without a server-side limit parameter: the demo previews 20 records,
cancels the remaining stream, and labels truncated results. Refine the pattern
to inspect another subset. Slot filtering is explicit rather than pagination:
outputs in the same block are not assumed to fit into a single preview.
Responses exceeding 1 MiB are rejected. Malformed
individual output records are reported separately from valid rows. Queries
pass cancellation signals when navigating away or replacing a request.

Kupo endpoints default to HTTPS port 1442 for every hosted network. Override
`VITE_DINGO_KUPO_URL` for Preview or the network-specific forms:
`VITE_DINGO_MAINNET_KUPO_URL`, `VITE_DINGO_PREPROD_KUPO_URL`,
`VITE_DINGO_MUSASHI_KUPO_URL`, `VITE_DINGO_DIJKSTRA_KUPO_URL`,
`VITE_DINGO_QUANTUM_DINGO_KUPO_URL`,
`VITE_DINGO_PRIME_TESTNET_KUPO_URL`, and
`VITE_DINGO_PRIME_MAINNET_KUPO_URL`.

For example, read the public Preview service without a wallet:

```sh
curl --fail -H 'Accept: application/json' \
  https://dingo.preview.blinklabs.cloud:1442/health
curl --fail https://dingo.preview.blinklabs.cloud:1442/checkpoints
```

Kupo match reads request `Accept: application/json;asset-quantity=string` and
retain quantities as decimal strings, avoiding JavaScript integer rounding.
An empty output preview is distinct from a failed request. Data is limited to
what the selected node has indexed.

[Desktop](docs/screenshots/kupo1440.png) · [Mobile](docs/screenshots/kupo390.png).

## Newer Dingo API capabilities

The playground offers read-only Ogmios JSON-RPC network and ledger-state
queries on HTTPS port 1337. Its price-bearing outputs preset accepts an asset
id in place of `{asset}`; Dingo scans that asset's current outputs for its
recognized price datum before sorting and paging. Transaction studio can
evaluate an imported script transaction with UTxO RPC and show script traces
without submitting it.

[Ogmios playground](docs/screenshots/ogmios-api-playground.png) ·
[Script evaluation](docs/screenshots/transaction-script-evaluation.png).

## Explore without a wallet

Browse the explorer, governance and survey results; preview SundaeSwap markets,
weekly charts, amounts and slippage quotes; edit Send recipients, token metadata
and survey drafts. Connect a wallet on the selected network when you want to sign or submit.
Wallet balances and wallet-owned assets are available only after connecting.
Send keeps asset choices when reconnecting the same payment address and filters
them against that wallet’s current assets; another address starts a separate bundle.
Browsing does not enable a wallet extension automatically. Connect when a
workflow needs keys, and manage or disconnect the connection from Wallet.

### Transaction studio

Open **Create & build → Transaction studio** (`/wallet/tools/transactions`) to build an
unsigned ADA payment from a payment-key address on the selected network, without a wallet extension. Dingo supplies that
address’s UTxOs, current protocol parameters and the current slot. Change returns
to the funding address; outputs carrying datums or reference scripts are excluded
from automatic funding. You can add up to 20 recipients.

Import a complete Babbage or Conway transaction using CBOR hex or a cardano-cli
JSON envelope. Raw hex is inspected immediately on paste, with supported-era compatibility
checked automatically. When compatible with both Babbage and Conway, raw imports
export as Conway; this does not identify their original era. Envelopes retain
their declared era. Inspection decodes locally and does not need a wallet or a working backend.
The view exposes outputs, assets, collateral, references, validity bounds,
metadata, scripts, redeemers and governance fields. It does not infer input
balances from input references or claim ledger validation.

Exports use cardano-cli JSON text envelopes with `type`, `description` and
`cborHex` fields, downloaded as `.tx` files. The type is `Tx ConwayEra` or
`Tx BabbageEra`, matching the transaction’s supported export era. The CBOR is a complete
transaction, including its existing witness set and auxiliary data. Both
unsigned and partially witnessed transactions use this format; the inspector
shows the number of key witnesses separately.

A connected wallet can add a CIP-30 partial witness to payment, native-script or
Plutus transactions when it supports the required signing keys. Dingo must first
resolve all spending, collateral and reference inputs on the selected network. The merge
verifies returned signatures and preserves the original body, script witnesses,
datums, redeemers, validity flag and auxiliary data. Witness count alone does not
prove a transaction is fully signed or valid. The studio never submits a
transaction; export it for a separate signing or submission workflow. No private
keys or recovery phrases are requested.

Governance actions, surveys and the representative directory share one
**Participate** section with contextual navigation. **Discover** combines app
experiences with live epoch progress and ADA supply; **Explore** groups blocks,
mempool, epochs, stake pools and network details. Transaction creation and
inspection live in **Create & build**, alongside token tools and document proofs.

The [application flow map](docs/application-flows.md) documents navigation, read
states, transaction lifecycles and Dingo API responsibilities.

## Included views

- Experience landing page with direct access to token minting, document proofs,
  swaps, wallet workshops, live data, and governance participation
- Participation hub connecting CIP-204 holder opinions, CIP-179 surveys, and
  official DRep voting

- Discover snapshot with epoch progress and ADA supply; Explore with recent
  blocks, activity, header versions, mempool, epochs, pools and network details
- Network supply, genesis settings, and era timing
- Block capacity as the highest utilization of block-body bytes, declared execution memory,
  or declared execution steps, against that block's epoch limits
- Blocks, transactions, addresses, stake accounts, assets, epochs, stake pools,
  DReps, mempool, and numeric transaction metadata labels (`metadata:123`);
  historical protocol parameters are searchable as `epoch:123`
- Transaction CBOR and metadata, UTxO datum/reference-script details,
  certificate records, redeemers, treasury donations, and required signers
- CIP-119 DRep names and anchor links, plus active, retired, and expired DRep
  filters
- Wallet balance, reward withdrawals, send, pool delegation, SundaeSwap V3 on
  Mainnet and Preview, and SundaeSwap V4 on Mainnet, Preview, and Musashi
- DRep Yes, No, and Abstain votes from governance action pages, with fee review,
  CIP-95 wallet signing, and submission through Dingo
- Blockfrost-compatible GET console and read-only Mesh POST console
- Governance proposals with deposits, lifecycle epochs, action descriptions,
  and paginated votes showing whether each vote counts; constitutional committee
  membership, authorization status, expiration epochs, and quorum
- API console presets for governance proposals, committee votes, asset and script
  catalogs, Blockfrost mempool, latest-block transaction CBOR, and retired pools

## Visual exploration

Interactive views use the configured Dingo APIs and connected wallet data:

- A live block conveyor keeps pending observations separate from confirmed blocks.
- Transaction value flows account for fees, deposits, withdrawals, minting, and collateral through a shared value pool.
- Block mosaics size transactions by serialized bytes, with activity filters, an automatic first page and explicit pagination.
- Wallet UTxO constellations share selection with the consolidation form, with a complete checkbox list for larger wallets.
- Governance chambers show ballot counts separately for each voter role, rather than weighted voting power.
- Asset landscapes distinguish loaded holders from unmapped supply and show mint/burn events in event order.
- Stake journeys separate earned reward epochs, effective delegation epochs, and dated ledger milestones.
- Epoch fingerprints compare aggregate activity with independently normalized axes and exact values.

Large histories load bounded pages on request. Visuals expose exact records,
keyboard controls, mobile layouts, and reduced-motion support.

The explorer includes transaction and block-size charts, ADA supply breakdowns,
reward and holder charts, an era table, adjacent-block navigation, and governance
action timelines.
Charts link to the underlying records and expose values on keyboard focus.
Pool identities use registered tickers and names returned by Dingo and show
ticker initials. Pool-controlled metadata and image URLs are never fetched
automatically by the browser.

Recent blocks and block details show the protocol version decoded from the
block header bytes returned by UTxO RPC. CIP-203 scheme-zero IDs identify
registered Amaru (65), Bean (67), Scarab (73), and TSUNAGI (79), alongside
historical Dingo (69) and Gerolamo (42). Registry-linked payload definitions
decode named integer, boolean and enum fields when they conform to supported
format 0. Other payloads remain opaque; unknown enum and layout values retain
their numbers. Reserved schemes are not interpreted. Unsignalled blocks
are displayed as assumed Haskell; legacy release minors identify Haskell.
Header versions are distinct from the current epoch's protocol parameters.

Global search accepts registered pool tickers and `$handle` names. Numeric pool
tickers can be qualified as `pool:8964` to distinguish them from block heights.
Both legacy CIP-25 and CIP-68 `$handle` ownership are supported.
Handle ownership, virtual-handle datums, and policy-registry data are resolved
through Dingo's Blockfrost-compatible API; no external Handle resolver is used.

Policy IDs open paginated asset catalogs. Asset searches accept concatenated
IDs, `policy.asset-name-hex`, and `asset:ID` to disambiguate transaction hashes
or an asset with an empty name. Policy assets can be filtered by name or ID
within the displayed page. Pool and DRep directories provide instant substring
filters over loaded directory records.

The recent header-version graph reuses decoded headers from the overview's
block list. It describes that recent window, rather than a daily network tally.

The wallet portfolio groups addresses and UTxOs by their stake credential and
shows available staking rewards, delegation, and the delegated pool's owner record.
Reward withdrawals include an amount and fee review, explicit wallet signing,
submission through Dingo, and confirmation tracking. Shared
stake credentials do not establish control of the corresponding payment keys.
Other pool ownership checks and historical address-balance charts run only on
request. Balance history compares up to six completed epoch-end snapshots with
the current balance and uses calendar dates on its axis. Unretained epochs are
identified and omitted without inferring balances. Addresses are displayed in
full with copy controls. Wallets exposing CIP-95 can also show their DRep
registration.

The swap view offers SundaeSwap V3 and V4 on Mainnet and Preview, SundaeSwap V4
on Musashi, and Minswap on Mainnet. Mainnet SundaeSwap token quantities use raw
on-chain units; ADA uses six decimals. Mainnet V3 loads selected ADA/USDCx and ADA/NIGHT
pools by their NFTs instead of scanning the full pool policy. V4 discovers authenticated pool NFTs and verifies the deployed order,
settings and constraint scripts through Dingo. Discovery uses one bounded
UTxORPC snapshot per payment credential, with network and script authentication
on each returned output. Constant-product, constant-sum, and stableswap pools
support reference quotes and swap intents; pools using other curve modules remain
visible without offering unsupported quotes. Assets without verified decimal
metadata use explicitly labelled raw units.

V4 orders specify offered assets, minimum received assets and an execution fee
budget. The selected pool supplies a reference quote; a scooper chooses the
execution route and may split execution across eligible pools. The view identifies
the order contract, minimum output, slippage, execution fee cap, refundable deposit
and network fee before signing. V3 retains its pool-specific order flow.

Weekly price charts sample pool reserves every six hours using pool NFT history
and transaction outputs from Dingo. History is cached for six hours; repeated
samples share transaction reads. V4 history reads at most 500 NFT transactions
and fetches CBOR only for the selected samples. These are reserve snapshots,
not trade candles. Order submission is separate from scooper execution.

Confirmed transactions have a visual passport, ADA and native-asset flow,
paginated input/output cards, declared execution-budget bars, verified key
signatures, decoded metadata and byte anatomy. Failed Plutus transactions
separate collateral effects from unapplied outputs and actions. Reference inputs,
datums and script witnesses can be inspected without connecting a wallet.
Metadata is checked against the transaction body’s auxiliary-data commitment
before display. Additional technical REST records load only when their
disclosure is opened.

## On-chain surveys

The Surveys section creates, discovers, answers, and cancels public CIP-179
version 5 surveys on the selected network. It supports the six built-in question types and
keyholder credentials, with required-signer proof verified from transaction
CBOR. Results validate question constraints and the inclusive epoch cutoff,
keep the latest valid response per credential in chain order, and exclude all
responses to a verified creator cancellation. Display aggregation is stated
beside each result; it is not ADA weighting or a count of unique people.

The app includes a parser for the Cardano Foundation free-text schema from
[its canonical source](https://github.com/cardano-foundation/state-of-the-developer-ecosystem/blob/main/survey/cip179/free-text.schema.json).
The schema is pinned to its verified BLAKE2b-256 hash, which must match the survey's anchor before use. Other
custom schemas, sealed surveys, external presentation documents, and roles that
require historical ledger membership snapshots are not supported. Runtime
survey reads and transaction submission use only Dingo APIs.

Discovery pages through metadata label 17. Tallying filters those metadata
records by survey reference before reading matching transaction CBOR and
inclusion data, reuses immutable reads, and limits concurrent verifications.
Publishing, responding, and cancelling each require an explicit transaction
review and wallet signature; public metadata is permanent.

## Holder answers on governance actions

CIP-204 records public Yes, No, or Abstain opinions directly against governance
entries, without a separately published survey. The participation hub and each
action page expose the answer flow. These opinions do not cast official votes.

The transaction uses label 1695 with ascending integer keys, a stake-key
credential, the action reference, and the selected answer. The wallet must sign
with that stake key through CIP-30. The app verifies the returned stake witness
before submitting through Dingo and bounds drafts to ten minutes or the next
epoch boundary, whichever comes first.

Eligibility reads the complete registration history and transaction inclusion
order. A stake key must be registered before the action's transaction and remain
registered without interruption through the tally point or closing epoch.
Ratification alone does not close answers. The earliest enactment, removal,
expiration, or action-lifetime boundary does.

Verified recounts load on request. They page through label 1695 metadata from
Dingo and read full proofs only for records referencing the selected action. They
validate confirmed transaction CBOR, auxiliary-data hashes, successful phase-2
validation, canonical keys, and required signers. The latest eligible answer per
action and stake credential counts. Malformed records are excluded, while API
failures prevent a partial recount from being presented as complete. Counts
represent stake credentials, not unique people or ADA-weighted voting power.
Each recount uses a fixed block-height snapshot so later registrations and
answers do not change the point being counted. CIP-204 remains a proposed
standard. The snapshot block hash is checked again before results are shown to
detect a rollback during the recount.

Expensive REST reads share bounded queues matching Dingo v0.90.5's per-client
admission limits. GET requests honor bounded `Retry-After` responses; mutations
are never automatically retried. Swap flows use SundaeSwap core 3.4.0 with the
Dingo query provider and verified Mainnet and Preview V3/V4 deployment configurations.

## Splash mainnet limit orders

Open `/wallet/splash?network=mainnet` to create a Splash limit order with an
explicit minimum output/input rate and funded execution terms. ADA uses six
decimal places; native token amounts use whole base units. The form shows the
step allowance, executor fee, additional ADA funding, and total ADA locked in
the order before signing. Execution and settlement draw from that funding.

Account discovery reads bounded pages across script addresses derived from the
wallet’s change, used, and unused addresses.
An output reference can load orders using other stake addresses. Cancellation
requires the committed cancellation key and returns the complete remaining
order value, including accrued assets, to its committed recipient.

The integration pins the mainnet order-script hash and its cancellation reference output.
It builds the canonical datum and beacon bytes locally and uses Dingo for all
chain reads, evaluation, and submission. Wallet identity, funding signatures,
transaction contents, validity, and input availability are checked around signing.

[Create desktop](docs/screenshots/splashcreate1440.png) ·
[Create mobile](docs/screenshots/splashcreate390.png) ·
[Cancellation desktop](docs/screenshots/splashcancel1440.png) ·
[Cancellation mobile](docs/screenshots/splashcancel390.png).

## Bodega mainnet prediction markets

Open `/wallet/bodega?network=mainnet` to browse Bodega V3 market state, buy or
sell outcome shares, and submit winning shares for a reward claim. The market
list joins project info and prediction outputs by their on-chain seed reference.
Transaction metadata supplies full event titles where available; the market ID,
deadline, outcome tokens, prices, and oracle result come from chain data.

Trading uses the market's liquidity parameter and current share totals to quote
the LMSR price. The form shows the outcome, quantity, fee, and value committed
to the position contract. A licensed batcher executes the order after submission.
The draft rechecks the market state, oracle result, wallet identity, funding
inputs, and signed transaction before submission. All chain reads, evaluation,
and submission use Dingo; no Bodega service API is called.

[Desktop](docs/screenshots/bodega-desktop.png) ·
[Mobile](docs/screenshots/bodega-mobile.png) ·
[Sell](docs/screenshots/bodega-sell.png) ·
[Claim](docs/screenshots/bodega-claim.png).

## MuesliSwap Mainnet limit orders

Open `/wallet/muesli?network=mainnet` to browse the active V2 order book in
bounded pages or inspect an unspent order by output reference. The screen
decodes on-chain order datums through Dingo and shows the offered asset,
remaining amount, target amount, and partial-fill permission.

A connected Mainnet base wallet can place an order with a minimum received
amount and choose whether to allow partial fills. New orders attach 2.65 ADA
for the output and matchmaker costs. The datum encoding is checked against a
published Mainnet order. An owner can cancel an unspent order; the cancellation
returns the full current output value to that wallet. The active script is
retrieved and hash-checked through Dingo. Chain reads, evaluation, and
submission use Dingo alone.

[Desktop](docs/screenshots/muesli-orders-desktop.png) ·
[Mobile](docs/screenshots/muesli-orders-mobile.png).

## Snek.fun Mainnet orders

Open `/wallet/snek?network=mainnet` to browse live Snek.fun bonding-curve
pools through Dingo. A Mainnet base wallet can place an exact-input buy or
sell order into the per-user order script address, inspect its pending orders,
and cancel a supported unspent order. Orders with unsupported datums cannot be
canceled in this screen. Pool and order datums, escrow values, script hashes,
and the cancellation reference script are checked against Dingo chain data.
The wallet reviews and signs each transaction; Dingo evaluates and submits it.
The browser saves an attempted transaction ID before submission so an
interrupted page can resume confirmation for that wallet.

Buy orders spend at least 1 ADA. Orders reserve 2.6 ADA for batcher execution
and return ADA, and expire after 30 minutes. The trader enters a minimum token
or ADA output that is recorded in the order datum. The demo shows the exact
input and minimum output rather than computing a bonding-curve quote. If a pool
changes before signing, review a new order.
Token quantities are entered in base units. Graduated pools trade on Splash
and are outside this order screen.

Screenshots: [Buy](docs/screenshots/snek-mainnet-buy.png) ·
[Sell](docs/screenshots/snek-mainnet-sell.png) ·
[My orders](docs/screenshots/snek-mainnet-orders.png) ·
[Mobile](docs/screenshots/snek-mainnet-mobile.png) ·
[Mainnet listing](docs/screenshots/snek-mainnet-listing.png).

## Dano mainnet concentrated-liquidity swaps

Open `/wallet/dano?network=mainnet` to inspect live CLMM pools and swap native
tokens directly. Pool discovery reads bounded pages at the enterprise pool
address through Dingo; a pool can also be loaded by its output reference. Token amounts use whole base units.
The quote shows the exact output, trading fee, and ADA settlement fee.

The integration authenticates pool identifiers, the reference script, and the
configuration NFT. A draft commits to the selected pool and configuration
outputs, checks funding signatures and wallet identity, and expires within one
epoch. If inputs or configuration change, refresh and review a new transaction.
ADA pools can be inspected; their staking-reward settlement is not implemented.
The source interfaces and mathematical formulas are attributed in
`src/lib/dano/NOTICE`.

![Dano swap on desktop](docs/screenshots/danoswap1440.png)
![Dano swap on mobile](docs/screenshots/danoswap390.png)

## FluidTokens V4 static lending pools

Open `/wallet/fluidtokens?network=mainnet` to create a lending pool with explicit
principal, collateral ratio, fixed total loan interest, and repayment periods.
The pool uses one installment and allows a full collateral claim after the
repayment window; it does not use oracle pricing or price-based liquidation.
ADA deposits include the pool's minimum ledger funding. Native-token pools
show their additional ADA funding separately.

Wallet pool discovery reads bounded pages across script addresses derived from
the wallet's change, used, and unused addresses, filtering against its known
payment cancellation keys. Cancellation
burns the pool identifier and returns all remaining pool value to the connected
wallet. Existing loans and their bond tokens remain active. Exact output lookup
can inspect script-managed pools; their cancellation requires the corresponding
script authorization and is not enabled in this payment-key workflow.

The configuration NFT and the deployed mint, spend, and cancellation scripts are
authenticated through Dingo. Funding signatures, wallet identity, reviewed
transaction bytes, expiry, and input availability are checked around signing.
Contract interfaces and deployment sources are attributed in
`src/lib/fluidtokens/NOTICE`.

[Create desktop](docs/screenshots/fluidcreate1440.png) ·
[Create mobile](docs/screenshots/fluidcreate390.png) ·
[Inspect desktop](docs/screenshots/fluidinspect1440.png) ·
[Inspect mobile](docs/screenshots/fluidinspect390.png).

## FluidTokens Aquarium tanks on Mainnet

Open `/wallet/aquarium?network=mainnet` to inspect live Aquarium tanks in
bounded pages or by output reference. The screen decodes each tank's owner,
allowed payment tokens, scheduled amount, and current on-chain value from
Dingo. Outputs without a supported tank datum are listed separately.

A connected wallet can create a Babel fee tank with ADA liquidity and one
native token at a fixed base-unit rate. The tank uses no whitelist or oracle.
Withdrawing a tank consumes its current output and requires a wallet input
at the tank's exact owner address, as required by the [published Aquarium
validator](https://github.com/FluidTokens/ft-cardano-aquarium-sc).
The active Plutus V3 script is fetched and hash-checked through Dingo; chain
reads, evaluation, and submission use Dingo alone.

[Desktop](docs/screenshots/aquarium-tanks-desktop.png) ·
[Mobile](docs/screenshots/aquarium-tanks-mobile.png).

## Indigo V3 INDY staking

Open `/wallet/indigo?network=mainnet` to stake INDY, add or withdraw stake,
claim ADA rewards, and close staking positions. INDY uses six decimal places.
New positions hold 2 ADA, returned on closure. Adjusting or closing a position
also settles its earned ADA rewards using the staking manager's on-chain
reward snapshot. Active governance votes restrict withdrawals until their
voting periods end.

Dingo authenticates the staking manager NFT, position tokens, and deployed
validator references. Wallet positions are filtered by known payment keys from
bounded pages of the shared staking address; a known output reference can be
loaded directly. Transaction review checks wallet identity, funding signatures,
reviewed bytes, expiry, and input availability around signing. Contract and
deployment sources are attributed in `src/lib/indigo/NOTICE`.

[Stake desktop](docs/screenshots/indigostake1440.png) ·
[Stake mobile](docs/screenshots/indigostake390.png) ·
[Position desktop](docs/screenshots/indigoposition1440.png) ·
[Position mobile](docs/screenshots/indigoposition390.png).

## Sending asset bundles

Send keeps a required ADA amount separate from additional native assets. The
visual chooser uses asset artwork, instant name or ID filtering, twelve assets
per page, and a persistent selection list with raw-unit quantities. Transaction
construction checks selected quantities against fresh wallet UTxOs and verifies
the recipient output's exact ADA and asset bundle before review and signing.
Editing transfer details discards the draft and prevents an outstanding signature
from being submitted for the earlier details.

## Testnet wallet tools

The wallet Tools section uses the connected CIP-30 wallet and existing Dingo
APIs. It includes:

- Batch ADA and native asset payments, with CSV recipient import and raw token
  quantities. Review shows the actual outputs, token-output ADA, change, and fee.
- Consolidation of selected wallet UTxOs, preserving native assets, and creation
  of equal ADA outputs. Consolidation excludes datum and reference-script
  outputs and does not spend other addresses merely sharing a stake key.
- SHA-256 document proofs in transaction metadata, with local file hashing and
  verification against confirmed transaction CBOR. Files are never uploaded;
  only the file name, digest, and message are published. A proof establishes the
  fingerprint's existence by the block timestamp, not authorship or ownership.
- Native token minting with editable CIP-25 metadata: a display name,
  description, artwork URI or generated SVG, named file references, and custom
  properties. Per-asset JSON imports and exports preserve supported custom
  fields. Review shows metadata from the actual unsigned transaction.
  Signature-and-expiry policies can be exported for burning; they do not cap
  supply or guarantee uniqueness. Minting and burning stop at policy expiry.
- CIP-95 DRep registration with the current deposit read from Dingo, and an
  explicit activity update that clears the metadata anchor.
- Direct testnet treasury donations using the ledger transaction field.

Every transaction requires separate build/review and sign/submit actions. Drafts
expire after at most ten minutes, wallet changes invalidate signing, and required
payment and DRep witnesses are verified before submission through Dingo.

### Visual gallery

Illustrative data, captured at desktop and mobile widths.

| View                    | Desktop                                              | Mobile                                             |
| ----------------------- | ---------------------------------------------------- | -------------------------------------------------- |
| Experiences             | [Desktop](docs/screenshots/discover1500.jpg)         | [Mobile](docs/screenshots/discover390.jpg)         |
| Participation           | [Desktop](docs/screenshots/participate1500.jpg)      | [Mobile](docs/screenshots/participate390.jpg)      |
| Holder answer review    | [Desktop](docs/screenshots/answer1500.jpg)           | [Mobile](docs/screenshots/answer390.jpg)           |
| Token metadata          | [Desktop](docs/screenshots/cip251500.jpg)            | [Mobile](docs/screenshots/cip25390.jpg)            |
| Asset bundles           | [Desktop](docs/screenshots/sendassets1500.jpg)       | [Mobile](docs/screenshots/sendassets390.jpg)       |
| Block conveyor          | [Desktop](docs/screenshots/conveyor1500.jpg)         | [Mobile](docs/screenshots/conveyor390.jpg)         |
| Transaction flow        | [Desktop](docs/screenshots/flow1500.jpg)             | [Mobile](docs/screenshots/flow390.jpg)             |
| Block mosaic            | [Desktop](docs/screenshots/mosaic1500.jpg)           | [Mobile](docs/screenshots/mosaic390.jpg)           |
| UTxO constellation      | [Desktop](docs/screenshots/constellation1500.jpg)    | [Mobile](docs/screenshots/constellation390.jpg)    |
| Governance chamber      | [Desktop](docs/screenshots/chamber1500.jpg)          | [Mobile](docs/screenshots/chamber390.jpg)          |
| Asset landscape         | [Desktop](docs/screenshots/asset1500.jpg)            | [Mobile](docs/screenshots/asset390.jpg)            |
| Stake journey           | [Desktop](docs/screenshots/stake1500.jpg)            | [Mobile](docs/screenshots/stake390.jpg)            |
| Epoch fingerprints      | [Desktop](docs/screenshots/epoch1500.jpg)            | [Mobile](docs/screenshots/epoch390.jpg)            |
| Pool logos & saturation | [Desktop](docs/screenshots/poollogos1500.jpg)        | [Mobile](docs/screenshots/poollogos390.jpg)        |
| Wallet pool saturation  | [Desktop](docs/screenshots/walletsaturation1500.jpg) | [Mobile](docs/screenshots/walletsaturation390.jpg) |

## Cardano mainnet

Select Mainnet or open `?network=mainnet` for live Cardano explorer, wallet,
creation, staking, rewards, governance, and survey workflows. Mainnet uses
Cardano address/network ID 1 and verifies network magic 764824073 through both
Dingo REST and UTxO RPC before transaction construction and submission. Wallet
network checks run again after signing; testnet addresses and funding are rejected.

Every mainnet dapp and aggregator entry includes a link to its official site,
including apps without a native Dingo integration. Native actions and official
external links are both available from the mainnet app catalog.
[Mainnet app cards](docs/screenshots/mainnet-wayup-optim.png).

Mainnet Markets supports Minswap V2 pool discovery, swap orders, liquidity
orders, wallet positions, and cancellation using its mainnet scripts and
reference outputs. Pool discovery uses bounded asset-only UTxO RPC pages with
opaque cursors. LP lookups filter by both token and pool payment credential, so
wallet-held LP tokens do not consume the lookup bound. Both paths authenticate
output credentials, pool tokens, and datums from the returned CBOR.

Mainnet liquidity also offers SundaeSwap V3 deposits and withdrawals for the
selected ADA/USDCx and ADA/NIGHT pools. Open
`/wallet/markets/liquidity?network=mainnet&venue=sundae`. Token and LP quantities
use base units; ADA uses six decimal places. The deposit form can match the
current reserve ratio. Estimates use integer arithmetic and are refreshed before
building. V3 liquidity datums specify supplied assets rather than minimum
returns, so execution uses the pool ratio at scooping time. Review shows the
refundable order deposit, scooper fee, network fee, and order reference.
[Deposit desktop](docs/screenshots/sundaeliquiditydeposit1440.png) ·
[Deposit mobile](docs/screenshots/sundaeliquiditydeposit390.png) ·
[Withdrawal desktop](docs/screenshots/sundaeliquiditywithdraw1440.png) ·
[Withdrawal mobile](docs/screenshots/sundaeliquiditywithdraw390.png).

An unexecuted V3 order can be cancelled by its transaction hash and output index
with the account that owns its cancellation key. Wallet and backend network
identity, draft expiry, required witnesses, and the reviewed transaction body
are checked again around signing. No protocol API is used.

Discover offers native SundaeSwap V3/V4 swaps through Dingo and also links to the official [SundaeSwap](https://app.sundae.fi/) and
[Liqwid](https://app.liqwid.finance/) mainnet applications. Those links open the
protocol’s own workspace. Minswap deployment identifiers follow the canonical
[Minswap SDK](https://github.com/minswap/sdk/blob/main/src/types/constants.ts).
Musashi V4 uses the deployment published by the official
[Musashi SundaeSwap app](https://app.musashi.sundae.fi/).

## WingRiders Rapid mainnet swaps

Open `/wallet/swap?network=mainnet&venue=wingriders` for direct pool swaps.
Dingo provides bounded pool pages, selected pool state, network identity,
reference scripts, transaction evaluation, and submission. Pool authentication
checks the script credential, validity marker, datum, and share inventory.
Selected pool reads resolve exactly one transaction output reference and
authenticate its pool script, marker, shares, and datum. Catalogue size and
wallet-held LP tokens do not consume the selected-pool lookup bound.
Quotes use integer arithmetic, exclude treasury balances and the pool ADA
reserve deposit, and support both directions and all four fee-asset modes.
Token amounts are shown in base units; ADA uses six decimal places.

Review and sign one atomic transaction. A changed pool or reference output,
wallet account or network, expired draft, changed signed body, or missing
funding signature stops submission. The current pool output is part of the
review scope, so a refresh cannot leave a draft attached to an older output.
The pool reference and datum follow the canonical
[WingRiders Rapid source](https://github.com/WingRiders/rapid-dex/tree/9e4921e373796b0d3feaf73a342246e24231cde5).

[ADA to token desktop](docs/screenshots/wingridersforward1440.png) ·
[ADA to token mobile](docs/screenshots/wingridersforward390.png) ·
[Token to ADA desktop](docs/screenshots/wingridersreverse1440.png) ·
[Token to ADA mobile](docs/screenshots/wingridersreverse390.png).

## Preprod markets

Markets brings existing Preprod contracts into the same Dingo-backed application:

- Minswap V2 pool discovery, weekly six-hour price samples, swap previews,
  liquidity deposits and withdrawals, wallet LP positions and order cancellation.
  Orders settle through Minswap batchers; the review separates execution fees,
  deposits and slippage minima. Dynamic-fee pools show a base-fee estimate.
- DeFi Kernel loan requests and offers, loan acceptance, repayment, elapsed
  interest application and expired claims; covered option writing, purchasing,
  exercise and expired writer reclaim; direct one-way and two-way order fills;
  and financial NFT spot listings and purchases. Bids remain inspectable.
- Gravity pool discovery and contract-output visualization. Its on-chain asset index
  locates oracle records describing token-holding contracts. Loaded holdings are
  distinct from available liquidity and swap quotes.

Preprod Discover also links to the official [GenWealth testnet app](https://demo.genwealth.app/)
for inheritance and recovery planning with test assets.
[Preprod Discover desktop](docs/screenshots/testnet-preprod-discover.png) ·
[mobile](docs/screenshots/testnet-preprod-discover-mobile.png).

Preprod Discover includes [Herd Breaker](https://github.com/Lakshmikanth-3/Herd-Breaker).
Its native pool view at `/wallet/herd-breaker?network=preprod` validates the
published pool NFT and datum, then displays current ADA and USDM holdings from
Dingo. The values are contract output holdings, not a trade quote. Discover also
links to the official [UVerify Preprod app](https://app.preprod.uverify.io/)
and [Tessera Preprod app](https://tessera-preprod.matthieu-pizenberg.workers.dev/).
Preview Discover links to the
[Tessera Preview app](https://tessera-preview.matthieu-pizenberg.workers.dev/).
[Herd Breaker desktop](docs/screenshots/herd-breaker-desktop.png) ·
[mobile](docs/screenshots/herd-breaker-mobile.png) ·
[Preprod apps desktop](docs/screenshots/testnet-preprod-apps-desktop.png) ·
[mobile](docs/screenshots/testnet-preprod-apps-mobile.png) ·
[Preview apps desktop](docs/screenshots/testnet-preview-apps-desktop.png) ·
[mobile](docs/screenshots/testnet-preview-apps-mobile.png).

Discovery and previews work without a wallet. Creation, signing and submission
require a compatible connected wallet and separate review. Dingo supplies all
chain reads, protocol parameters, transaction evaluation and submission; protocol
websites and source links are references, not data dependencies. Discovery is
paged and bounded, so counts describe loaded outputs rather than total market
size. Market routes preserve the selected network; Preview retains SundaeSwap.

Kernel deployment identities and datum layouts follow the pinned upstream
specifications recorded in `src/lib/kernel/protocol.ts`. Minswap transaction
layouts and integer quote calculations follow the upstream SDK; attribution and
its license are included in `src/lib/minswap/`.

| Preprod view | Desktop | Mobile |
| --- | --- | --- |
| Liquidity | [Desktop](docs/screenshots/preprod-liquidity1500.jpg) | [Mobile](docs/screenshots/preprod-liquidity390.jpg) |
| Gravity pool monitor | [Desktop](docs/screenshots/preprod-gravity1500.jpg) | [Mobile](docs/screenshots/preprod-gravity390.jpg) |
| Direct order book | [Desktop](docs/screenshots/preprod-orders1500.jpg) | [Mobile](docs/screenshots/preprod-orders390.jpg) |
| Covered options | [Desktop](docs/screenshots/preprod-options1500.jpg) | [Mobile](docs/screenshots/preprod-options390.jpg) |
| Financial NFT marketplace | [Desktop](docs/screenshots/preprod-marketplace1500.jpg) | [Mobile](docs/screenshots/preprod-marketplace390.jpg) |

The contract lifecycle tests execute pinned Kernel validators with the Blaze VM
on an isolated in-memory ledger. The VM is a direct development dependency at
the same version used by the application SDK; these tests require no wallet,
external protocol API or transaction submission.

## DeFi Kernel on Mainnet

Open `/wallet/markets/orders?network=mainnet` to discover, create, fill, and
cancel one-way limit orders through the existing DeFi Kernel contracts.
Discovery reads bounded beacon-policy pages from Dingo. Prices and partial fills
use integer arithmetic with payment rounded up to the contract’s requested rate.
Native token amounts use base units; ADA uses six decimal places.

Open `/wallet/markets/marketplace?network=mainnet` to browse Cardano
Aftermarket listings and bids, create spot listings, and purchase supported
spot listings. The marketplace uses live Mainnet reference outputs for its
validator, beacon, and payment observer. Its records and transaction drafts
are checked against the pinned
[Cardano Aftermarket source](https://github.com/fallen-icarus/cardano-aftermarket/tree/ba6ee294584debbf9f2f00175fd73fb293cf2972).

Mainnet order reference outputs are verified against the validator and beacon hashes
from the pinned [CardanoSwaps source](https://github.com/fallen-icarus/cardano-swaps/tree/2bb88c506a8fe640a7d851409dd509a844545a6c).
The wallet signs the reviewed body and auxiliary data; funding witnesses,
backend identity, expiry, and all spending and reference inputs are checked
around signing. Lending, options, and two-way swaps retain their Preprod deployments.

[Desktop](docs/screenshots/cardanoswaps1440.png) ·
[Mobile](docs/screenshots/cardanoswaps390.png).

Mainnet Aftermarket: [Desktop](docs/screenshots/mainnet-aftermarket-desktop.png) ·
[Mobile](docs/screenshots/mainnet-aftermarket-mobile.png).

## Exact 24-hour header comparison

Explore’s Header versions view reads every block in the 24-hour window ending
at Dingo’s latest block snapshot. It uses paginated UTxO RPC `DumpHistory`, not
sampling or one request per block. Native header hashes, parsed metadata, parent
links and height continuity are checked before the completed window is shown.
The frozen snapshot is rechecked against Dingo’s canonical chain.

A share bar by node implementation, one ranked row per header version, hourly bars
and alternative-node markers expose even rare header versions. Select a version or hour to inspect its blocks. The block list is
paginated; counts always cover the verified records rather than just displayed
links. CIP-203 scheme, identifier and payload fields identify self-reported producers.
Payload fields use supported registry-linked definitions; unspecified,
nonconforming and unsupported formats remain opaque.
IDs 42 and 69 identify historical Gerolamo and Dingo. Registered IDs 65, 67,
73, and 79 identify Amaru, Bean, Scarab, and TSUNAGI. Unsignalled blocks remain
assumed Haskell; opt-outs and unsupported or unregistered signals stay
unidentified.

The bundled registry is pinned to the [CIP-0203 registry snapshot](https://github.com/cardano-foundation/CIPs/blob/c7d5a3897c75aef9e0cf6c37187da7d25ecc1248/CIP-0203/registry.json).
Definitions are bundled from their registry-linked sources and validated before
use, including bit bounds, overlaps, unique field names and selector widths.
Updating a snapshot requires updating the matching source URL and data; the
browser does not fetch producer-supplied definitions. The linked Amaru
definition uses format 0 with a versioned layout containing elapsed days and
flags. Historical Dingo (69) and Gerolamo (42) signals remain separate from
registered identifiers.

Representative producer signals: [Desktop](docs/screenshots/producer-registry1440.png)
· [Mobile](docs/screenshots/producer-registry390.png).

Loading is progressive and can be cancelled by switching to Latest blocks or
leaving the page. Compact verified header records are cached per network and
backend in browser storage, with canonical boundary and tail checks before
reuse. Native header CBOR is retained to authenticate cached hashes and version fields; full blocks and transaction bodies are not persisted. Incomplete reads
remain explicitly incomplete and can resume their verified prefix.

[Desktop comparison](docs/screenshots/header-history1500.jpg) · [Mobile comparison](docs/screenshots/header-history390.jpg)

## Visual transaction review and block capacity

Transaction details group repeated addresses into value-flow branches. Select a
branch to inspect its full address and amount, switch assets, or expand every
branch. Sources enter a shared value pool; the diagram does not attribute an
individual input to an output.

Explore → Network includes a block capacity cockpit. The byte, execution-memory
and execution-step gauges use the selected block and its epoch limits. Any
resource at its limit makes the block full. The recent-block bars show serialized
size; selecting one loads its exact resource budgets without fetching every
full block.

Transaction rehearsal visualizes the actual draft before signing and works for
offline Studio imports. It shows output allocation, network fees, mint/burn,
withdrawals and separate collateral/reference inputs. Output allocation is not a
wallet balance forecast: unresolved input values and address ownership are not
inferred. Signing still requires explicit approval of the reviewed draft.

| Visual | Desktop | Mobile |
| --- | --- | --- |
| Block capacity cockpit | [Desktop](docs/screenshots/capacity-review1500.jpg) | [Mobile](docs/screenshots/capacity-review390.jpg) |
| Transaction flow inspection | [Desktop](docs/screenshots/flow-review1500.jpg) | [Mobile](docs/screenshots/flow-review390.jpg) |
| Transaction rehearsal | [Desktop](docs/screenshots/rehearsal-review1500.jpg) | [Mobile](docs/screenshots/rehearsal-review390.jpg) |
| Native-asset rehearsal | [Desktop](docs/screenshots/rehearsal-native1500.jpg) | [Mobile](docs/screenshots/rehearsal-native390.jpg) |
| Pool owner metadata | [Desktop](docs/screenshots/pool-profile1440.png) | [Mobile](docs/screenshots/pool-profile390.png) |

Pool detail pages show both bech32 and hex pool identifiers, a recent producer
signal from the current epoch, paginated delegators, and owner metadata with
provenance. Registered IPv4, IPv6, DNS and DNS SRV relays have copyable endpoints. SRV records retain their own port discovery; addresses are registration data, not reachability checks.

Epoch totals use a browser cache scoped to the selected network and Dingo backend:
completed epochs stay fresh for seven days, current-epoch snapshots for ten
minutes. Cache expiry survives reloads without being extended, and partial
snapshots are never promoted to completed totals. Observed rollbacks clear stored
summaries. Refresh totals forces a new Dingo read; heavy epoch-summary reads are
serialized. Cached snapshots show their read time.

Pool profiles display the registered owner metadata returned by Dingo and link
to its declared website and source. Pool icons load through the same-origin
`/pool-image` Pages Function. It verifies the primary document against the
registered BLAKE2b-256 hash before resolving CIP-6 extended metadata and images.
The browser never requests pool-controlled metadata or image servers directly.
Missing or unusable images retain ticker initials.

The image endpoint runs in Cloudflare Pages Functions, using Cloudflare's public
fetch network rather than a node's network access. It accepts HTTP(S) domain
URLs without credentials or custom ports, validates every redirect, limits
metadata to 1 MiB and images to 2 MiB, and bounds the complete read to ten
seconds. Only recognized image formats are returned, with upstream headers
removed and SVG documents sandboxed. Successful responses are cached for one
hour, keyed by the metadata URL, hash and image position. An image that cannot
decode advances to the next candidate through the proxy. Static hosting without Pages Functions
does not serve the image endpoint. To test the complete app locally, run
`npm run build` and `npx wrangler pages dev dist`; Vite alone serves the UI.

## Transaction tracking and Plutus data

Open `/explorer/track` to follow a transaction ID on the selected network.
Transaction detail pages also show the tracker. It distinguishes submission
receipts recorded in this tab, current mempool observations, indexed inclusion,
script failure, and confirmation depth. Inclusion is re-read every ten seconds
and reset when the chain stream rolls back or reconnects. Confirmation depth
comes from the canonical block at the inclusion height. Missing records do not
prove rejection, and confirmation depth is not a finality guarantee. When a
validity upper bound is known from a submission receipt, a mempool observation,
or, on a transaction detail page, the indexed transaction's `invalid_hereafter`,
the tracker explains expiry without excluding earlier inclusion that has yet to
be indexed.
Submission receipts retain at most fifty transaction IDs, timestamps, and
validity bounds in memory; reloading clears them.

Open `/wallet/tools/data` for the datum and redeemer workbench. Paste Plutus data
CBOR for local decoding, or load a transaction ID to inspect inline datums,
witness datums, redeemers, and resolved reference inputs. Spending redeemers link
to inputs in ledger order. Script links expose the relevant script API record;
reference-script availability does not establish which redeemer uses it. Unknown
schema fields remain structural values rather than guessed contract labels.
Integers use decimal strings, byte strings remain hex, and the original CBOR and
data hash can be copied. Local decoding accepts up to 64 KiB and displays at most
2,048 nodes with 64 levels of nesting. Invalid selected data reports its own
error while other transaction data remains available.

Experiences include expandable **Build this yourself** sections with setup
steps for your own Dingo instance and JavaScript, cURL, and SDK examples.
Sync your node to the selected network, enable API storage and the relevant
listeners, then replace the local endpoint constants with your own URLs.
Hosted browser clients need reachable HTTPS APIs and their exact origin allowed by
your node’s CORS configuration. The examples use local listeners rather than
the demo’s hosted APIs. See the [Dingo quick start](https://docs.blinklabs.io/guides/dingo/002-quick-start-overview/)
and [API configuration](https://docs.blinklabs.io/guides/dingo/006-apis-and-archive/).
Examples make read-only requests; transaction construction and signing remain
explicit in the linked implementation.

## Musashi and Leios

Musashi Discover links to a Gravity DEX pool monitor for the five pool contracts
used in its 160-swap [Musashi block](https://demo.blinklabs.io/explorer/block/14665?network=musashi).
The monitor reads current contract outputs through Musashi Dingo and shows loaded
holdings, not swap quotes or available liquidity. The public
[Gravity site](https://gravitydex.app/) is linked separately.
[Musashi Discover desktop](docs/screenshots/testnet-musashi-discover.png) ·
[mobile](docs/screenshots/testnet-musashi-discover-mobile.png) ·
[Gravity monitor desktop](docs/screenshots/testnet-musashi-market.png) ·
[mobile](docs/screenshots/testnet-musashi-market-mobile.png).

Choose **Musashi** in the network selector, or open
`/explorer/leios?network=musashi`. Musashi uses network magic `164` and independent
REST, UTxO RPC, and Mesh endpoints. Override them with
`VITE_DINGO_MUSASHI_BLOCKFROST_URL`, `VITE_DINGO_MUSASHI_UTXORPC_URL`, and
`VITE_DINGO_MUSASHI_MESH_URL`. Preview and Preprod overrides are not reused.
Switching networks disconnects the wallet and removes entity-specific context.
Swap integrations retain their deployed contract boundaries: Minswap and
WingRiders are Mainnet-only, SundaeSwap V3 supports Preview and Mainnet, and V4
additionally supports Musashi.

The Leios view samples the latest twelve indexed ranking blocks. It decodes
native Dijkstra headers and bodies, verifies their header hashes and indexed
positions, and shows two independent lanes: announced endorser-block manifest
sizes and certificate presence. Select a block to inspect its announcement,
ranking-body transaction count, certificate bitfield size, and aggregate
signature size. Block detail pages expose the same data in an optional panel.
Protocol-version displays and header history understand the Dijkstra envelope.

Musashi block pages also list transactions with serialized sizes and fees. For
certifying blocks, the certified EB identity and announced manifest size come
from the previous ranking block. Transaction bytes are summed separately from
the manifest and ranking-block bytes. Pages load in groups of 100; **Read all
transaction sizes** loads the remaining pages. Totals stay marked as partial
until all indexed transactions have decoded successfully.

Announced bytes count announcements, including repetitions; they are not executed
throughput. A certificate concerns an earlier announcement and is not paired
with the announcement in the same ranking block. Signer counts are set-bit
counts, not committee size, voting weight, or quorum. Certificates are decoded
from node-supplied chain data rather than independently verified in the browser.
Unsupported native records do not discard other decoded observations. Chain
rollback and reconnect invalidate the sampled block list, clearing orphaned
selections. The developer section includes REST and UTxO RPC examples.

## Whole mempool overview

When more than 12 transactions are pending, the transaction web opens an overview
of the entire pending set. Circle size scales with fee; connections identify
transactions spending another pending transaction’s output. Search by hash, zoom,
or drag the view, then select a transaction to inspect its fee, inputs, outputs,
and native assets. The input/output view appears before the collapsed
pending-transaction table, which can be expanded for exact rows. Transaction
view retains the paginated input/output webs.

## Dijkstra and Prime networks

Dijkstra, Prime Testnet, and Prime Mainnet have separate REST, UTxO RPC, and
Mesh connections. Their overrides use `VITE_DINGO_DIJKSTRA_BLOCKFROST_URL`,
`VITE_DINGO_DIJKSTRA_UTXORPC_URL`, `VITE_DINGO_DIJKSTRA_MESH_URL`,
`VITE_DINGO_PRIME_TESTNET_BLOCKFROST_URL`,
`VITE_DINGO_PRIME_TESTNET_UTXORPC_URL`, and
`VITE_DINGO_PRIME_TESTNET_MESH_URL`, plus the corresponding
`VITE_DINGO_PRIME_MAINNET_*` overrides. Network identity checks require magic 6,
3311, and 764824073 respectively. Both Prime networks display AP3X with up to
six decimal places, keeping at least two.

Wallet swaps remain available only for networks with configured market deployments.
Musashi header history uses its genesis slot clock because all its eras activate at genesis.

## Reactor Bridge on Prime Testnet

Open **Markets → Bridge** on Prime Testnet to transfer test AP3X to Vector or
Nexus Testnet. Transfers are built locally with Blaze and Dingo, reviewed in the
browser, signed by the connected CIP-30 wallet, and submitted through Dingo’s
UTxO RPC service. Reactor’s live API supplies route availability, transfer limits,
bridge fees, validator-change status, and delivery progress. Prime inclusion and
bridge delivery are displayed separately.

The Prime lock output pays the transfer amount plus the current bridge fee to
`addr_test1wr44r7qudqwrpsgfs3m4t47x7xmw55dk4k96faak0w4aeqqxxwlvt`.
Metadata label 1 records `d` (destination chain), `fa` (bridge fee), `s` (sender),
`t` (`bridge`), and `tx` (recipient `a` and amount `m`). Address strings use
40-character chunks; Nexus destinations omit their `0x` prefix in metadata.
Vector Testnet uses network-ID-1 `addr1` payment addresses; Prime Testnet uses
network ID 0 and magic 3311. These formats match the official Reactor testnet
transaction builder for both routes.

Funding inputs must match the wallet’s plain outputs on Dingo. Review is
invalidated by form or wallet changes. Before and after signing, the application
checks the selected Prime network, account, expiry, funding availability, and
current bridge conditions. Every required funding signature is verified before
submission. Native tokens remain in wallet change.

The same-origin `/reactor` Pages Function relays only settings, validator status,
and Prime transaction lookups from Reactor’s fixed testnet API. It forwards no
wallet credentials or transaction submissions. Local static-only Vite hosting
does not run Pages Functions; use a Pages Functions environment for live Reactor
data. The bridge stays unavailable when these reads fail.

[Reactor architecture](https://developers.apexfusion.org/documentation/reactor-bridge-technical-overview)
· [Official testnet application](https://reactor.testnet.apexfusion.org/)
