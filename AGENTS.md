# AGENTS.md

Guidance for AI agents working in this repository.

## Project

**KopAsset** — a testnet-only Web3 platform for US cooperative (co-op) productive-asset funding and simulated revenue distribution, built on top of a pnpm monorepo template. Full product spec: `docs/koperasi-rwa-web3-documentation.md` — read it before making product or contract decisions. Implementation plan: `docs/plan/README.md` (one document per phase).

## Demo data and localization (US context)

The app is **US-based**. The product spec was originally written around an Indonesian koperasi and a mock Rupiah token; that framing is **superseded**. Wherever the spec says Indonesian/koperasi/mIDRX, read US cooperative/mUSD. Rules for all example data, seed data, fixtures, tests, and UI copy:

- Demo token is **MockUSD** (`MockUSD.sol`), symbol **mUSD**, 6 decimals (USDC-style). Never mIDRX/Rupiah.
- Cooperative and campaign examples use US co-ops (e.g. Cascade Roasters Co-op, Prairie Grain Growers Co-op, Penobscot Fishing Co-op) and US-plausible assets, locations, and reporting periods.
- Person names in seeds/fixtures are realistic US names, amounts are USD-scale, dates use US conventions.
- UI copy is English; keep `@repo/i18n` wired but English is the only launch locale.
- The app name **KopAsset** is retained for now (rename would be a separate decision).

Hard boundaries (never violate, never add as "stretch goals"):

- Testnet only. No mainnet deployment, no real USD/fiat, no real investment solicitation.
- No tradable participation tokens, secondary market, lending, or guaranteed yield.
- No upgradeable proxy contracts in the MVP.
- The mUSD token and onchain records do not represent legal membership, securities, or enforceable rights. Keep that disclaimer visible in UI and docs.

## Architecture

The chain is the source of truth for financial state (membership eligibility, contributions, refunds, asset status, revenue deposits, claims). The backend is authoritative only for offchain metadata and private data. Never treat an indexed DB row as stronger evidence than a direct contract read.

| Data | Location |
|---|---|
| Member wallet status, funding rules, contributions, refunds, revenue, claims, document hashes | Onchain |
| Member PII, asset metadata/images, document files, search/analytics | Offchain (DB / S3) |

Contract set (Foundry, in `packages/contracts`):

- `MockUSD.sol` — 6-decimal ERC-20, rate-limited faucet (10,000 mUSD / 1-day cooldown).
- `CooperativeRegistry.sol` — member status (`None/Active/Suspended`), stores only salted member-ID hashes. Never store raw PII onchain.
- `CooperativeAssetPool.sol` — campaign state machine and revenue accounting.

Asset state machine: `Funding → Funded → Active → Closed`, with `Funding → Failed → refunds` on missed deadline. Invariants: contributions never exceed target; target immutable after campaign start; Failed never becomes Active; Active/Closed never becomes Failed; closing preserves outstanding claims.

Revenue accounting: cumulative revenue-per-contribution-unit (`REWARD_PRECISION = 1e18`), pull-based claims. Never loop over members onchain.

## Monorepo layout

| Path | Package | Role |
|---|---|---|
| `apps/api` | `@repo/api` | Hono API on Node. Better Auth at `/api/auth/*`, Prisma + Postgres, Zod validation. |
| `apps/platform` | `@repo/platform` | Member-facing React app (port 3000). Vite, TanStack Router file routes, TanStack Query. |
| `apps/admin` | `@repo/admin` | Admin React app (port 4000). Same stack as platform. |
| `packages/api-client` | `@repo/api-client` | Typed Hono RPC client shared by frontends. |
| `packages/config` | `@repo/config` | Typed server-side env config. Add new env vars here, not via raw `process.env`. |
| `packages/chain` | `@repo/chain` | Typed contract ABIs and shared Web3 types; chain/address clients arrive in later phases. |
| `packages/ui` | `@repo/ui` | Shared shadcn components (linter disabled for `src/components/**`). |
| `packages/storage` | `@repo/storage` | S3-compatible object storage (document uploads). |
| `packages/worker` | `@repo/worker` | Redis + BullMQ worker. Home for the chain event indexer. |
| `packages/i18n`, `packages/logger`, `packages/telemetry` | — | i18next, Pino, OpenTelemetry setup. |
| `packages/contracts` | `@repo/contracts` | Foundry project: Solidity sources, tests (`test/{unit,fuzz,invariant}`), deploy scripts, exported ABIs (Phase 2). OZ + forge-std as pinned git submodules. |

Packages are source-only: they export `.ts`/`.tsx` directly, no build step. API/backend modules live under `src/modules/<name>/` with `router.ts`, `schema.ts`, `services.ts`, `types.ts`, and colocated `*.test.ts`.

Planned split of doc responsibilities: the event indexer (long-running sync loop) belongs in `packages/worker`, not inside the Hono request path; the API reads the projected DB and serves typed endpoints.

## Commands

```sh
pnpm install
cp .env.example .env                      # then set BETTER_AUTH_SECRET (32+ chars)
docker compose -f docker-compose.dev.yaml up -d   # Postgres :15432, Redis :16379
pnpm db:generate && pnpm db:migrate

pnpm --filter @repo/api dev
pnpm --filter @repo/platform dev
pnpm --filter @repo/admin dev
pnpm --filter @repo/worker dev

pnpm test          # all Vitest suites
pnpm typecheck     # all packages
pnpm check         # Biome lint + format check
pnpm check:fix     # Biome auto-fix
pnpm createsuperuser
```

Contracts:

```sh
git submodule update --init --recursive   # once, after clone
forge build && forge test          # run from packages/contracts
forge fmt --check && forge lint
pnpm --filter @repo/contracts export-abi
anvil                              # local chain
forge script script/DeployLocal.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
```

Root scripts load env via `pnpm with-env` (dotenv against root `.env`); app-level scripts do the same against `../../.env`.

## Conventions

- **Formatting/linting**: Biome. 2-space indent, 100-char lines, double quotes, semicolons, trailing commas. Run `pnpm check:fix` before committing. `routeTree.gen.ts` is generated — never edit.
- **TypeScript**: strict; every package has `typecheck`. Zod for all API input validation.
- **API types**: expose routes through Hono RPC so `@repo/api-client` stays typed end-to-end. Frontends must use `createApiClient()` and Better Auth client methods, not raw fetch.
- **Auth**: Better Auth (email/password + admin role) is already wired. Wallet auth (SIWE-style nonce signature) should extend Better Auth, not replace it. Backend must never custody member private keys or sign member transactions.
- **DB**: Prisma + Postgres (keep Prisma; ignore the doc's Drizzle suggestion). Schema in `apps/api/prisma/schema.prisma`; migrate with `pnpm db:migrate`.
- **Frontend**: React 19, no `useEffect` data fetching — use TanStack Query. File-based routes under `src/routes/`. UI components from `@repo/ui`.
- **Testing**: Vitest for TS. Contracts require unit + fuzz + invariant tests (Foundry) before any deployment; key invariants are listed in the doc §10.3 (solvency: pool balance ≥ refundable contributions + unclaimed revenue).

## Web3 rules

- Wallet writes are signed by the user via Wagmi/Viem in the browser; the backend only reads the chain (Viem public client).
- ERC-20 flows must handle the approve → transferFrom two-step explicitly in UX.
- Contracts: OpenZeppelin access control, SafeERC20, ReentrancyGuard on refund/claim, checks-effects-interactions, custom errors, no unbounded loops.
- Indexer: unique event key = chainId + txHash + logIndex; process in block/log order; wait for confirmations; idempotent projections; support full resync.
- Every write flow in the UI must surface the full tx lifecycle (wrong network, allowance needed, awaiting signature, submitted, confirmed, reverted-with-reason), not just a spinner.
- Contract addresses and chain ID are configuration (`VITE_CHAIN_ID`, `VITE_*_ADDRESS`), never hardcoded.
- Deployment to public testnet is manual, never from CI.
