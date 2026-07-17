# KopAsset

Testnet-only US cooperative productive-asset funding and simulated revenue distribution. MockUSD
(`mUSD`) and onchain records have no monetary value and do not create legal membership,
securities, asset ownership, or enforceable rights to income.

pnpm workspace with:

- `apps/api`: Hono API on Node.js.
- `apps/platform`: React + Vite + TanStack Router file routes + TanStack Query.
- `apps/admin`: React + Vite + TanStack Router file routes + TanStack Query.
- `packages/api-client`: typed Hono RPC client shared by the frontend apps.
- `packages/config`: typed server-side environment config.
- `packages/chain`: typed contract ABIs and shared Web3 types.
- `packages/contracts`: Foundry project with the KopAsset Solidity contracts (MockUSD, CooperativeRegistry, CooperativeAssetPool).
- `packages/i18n`: i18next setup shared by the frontend apps.
- `packages/logger`: Pino logger setup with OpenTelemetry-friendly trace fields.
- `packages/storage`: S3-compatible object storage primitives.
- `packages/telemetry`: OpenTelemetry Node SDK setup for API and worker services.
- `packages/ui`: shadcn UI components shared by the apps.
- `packages/worker`: Redis + BullMQ confirmation-aware chain event indexer.

Packages are source-only: they export their `.ts`/`.tsx` files directly and do not have a build step.

## Setup

```sh
pnpm install
git submodule update --init --recursive   # Foundry deps for packages/contracts
cp .env.example .env
# Set BETTER_AUTH_SECRET, MEMBER_DATA_ENCRYPTION_KEY, and MEMBER_ID_HASH_SALT.
docker compose -f docker-compose.dev.yaml up -d
pnpm db:generate
pnpm db:migrate
```

## Development

```sh
pnpm --filter @repo/api dev
pnpm --filter @repo/platform dev
pnpm --filter @repo/admin dev
pnpm --filter @repo/worker dev
```

## Tests

```sh
pnpm test
```

This runs the base Vitest suites for API, Platform, Admin, and Worker, plus the Foundry suite in
`packages/contracts` when `forge` is installed. The Postgres + Anvil integration suites are explicit:

```sh
pnpm --filter @repo/api test:integration
pnpm --filter @repo/worker test:integration
```

See `packages/contracts/README.md` for contract-specific commands.

## Auth and API Client

The API uses Better Auth for email/password admin auth, SIWE wallet auth, session cookies, and admin
roles. Better Auth is mounted at `/api/auth/*`; wallet clients use `/api/auth/siwe/nonce` and
`/api/auth/siwe/verify`. Nonces are single-use and signatures are bound to the configured domain and
testnet chain. Custom API routes use Hono RPC types through `packages/api-client`.

Frontend apps should use:

- Better Auth client methods for sign-in, sign-up, and sign-out.
- `createApiClient()` from `@repo/api-client` for typed API routes such as `/session` and `/users`.

Configure auth with `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and `CLIENT_ORIGINS` in `.env`.
Use a unique `BETTER_AUTH_SECRET`; production environments reject the default value and secrets
shorter than 32 characters.

Create or promote an admin user:

```sh
pnpm createsuperuser
```

## Storage

`packages/storage` holds private asset documents in S3-compatible storage. The development Compose
stack starts MinIO at `localhost:19000` (console: `localhost:19001`) and creates a private `kopasset`
bucket. The API validates size, MIME signature, and content type, computes SHA-256 server-side, and
issues five-minute download URLs only to authenticated members or administrators.

```ts
import { getStorageConfig } from "@repo/config";
import { createStorage } from "@repo/storage";

const storage = createStorage(getStorageConfig());

await storage.putObject({
  key: "uploads/example.txt",
  body: "hello",
  contentType: "text/plain",
});
```

Configure it with `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and optional endpoint/path-style/public URL variables in `.env`.

## Chain indexer

Configure `CHAIN_ID`, `CHAIN_RPC_URL`, the three server-side contract addresses, confirmation count,
and start block in `.env`. Addresses come from the manual local/testnet deployment; they are never
hardcoded. The worker processes finalized events in block/log order and stores a unique raw event at
`(chainId, transactionHash, logIndex)` before applying its projection atomically.

```sh
pnpm --filter @repo/worker indexer:sync
pnpm --filter @repo/worker indexer:resync
```

`indexer:resync` preserves admin-authored metadata, encrypted member records, uploads, and revenue
reports while rebuilding chain-derived state. Member numbers use AES-256-GCM at rest; the separate
deployment salt produces the `memberIdHash` used by the registry contract.

## Logging

`packages/logger` exports Pino helpers for structured JSON logs.

```ts
import { loggerConfig } from "@repo/config";
import { createLogger } from "@repo/logger";

const logger = createLogger({
  ...loggerConfig,
  service: "api",
});

logger.info({ userId: "user_123" }, "User signed in");
```

Trace-aware helpers use OpenTelemetry-compatible `trace_id`, `span_id`, and `trace_flags` fields. When telemetry is enabled, active span context is attached to Pino logs automatically.

## Telemetry

`packages/telemetry` starts the OpenTelemetry Node SDK before API and worker modules load, so auto-instrumentation can patch supported Node libraries.

Telemetry is disabled by default. For local span output:

```sh
ENABLE_TELEMETRY=true
TELEMETRY_EXPORTER=console
```

For an OTLP HTTP collector:

```sh
ENABLE_TELEMETRY=true
TELEMETRY_EXPORTER=otlp
TELEMETRY_EXPORTER_OTLP_ENDPOINT="https://collector.example.com/v1/traces"
TELEMETRY_EXPORTER_OTLP_METRICS_ENDPOINT="https://collector.example.com/v1/metrics"
TELEMETRY_API_KEY="..."
TELEMETRY_API_KEY_HEADER="authorization"
```

If `TELEMETRY_API_KEY_HEADER` is `authorization`, the exporter sends `Authorization: Bearer <key>`. Other header names send the raw key value, which fits providers that expect headers such as `x-honeycomb-team`.

## Docker

```sh
cp .env.example .env
# Set BETTER_AUTH_SECRET in .env, for example:
openssl rand -base64 32
docker compose up --build
```

This full-stack Compose file starts Caddy, Postgres, Redis, API, and Worker. Caddy serves the built Platform and Admin frontend assets, reverse proxies the API, and is the only public service. API, Postgres, Redis, and Worker stay internal to the Compose network. The Docker services still use the single root `.env`; `DOCKER_DATABASE_URL` and `DOCKER_REDIS_URL` point containers at the Compose service names.

The API container runs Prisma migrations with `pnpm db:deploy` on startup. If you already created a local Compose database with the older `db:push` flow, reset the local volume or baseline the database before switching to migrations.

The default local URLs are:

- Platform: `http://localhost`
- Admin: `http://admin.localhost`
- API health: `http://api.localhost/health`
- Postgres with `docker-compose.dev.yaml`: `localhost:15432`
- Redis with `docker-compose.dev.yaml`: `localhost:16379`
- MinIO API with `docker-compose.dev.yaml`: `localhost:19000`
- MinIO console with `docker-compose.dev.yaml`: `localhost:19001`

For production, set the public addresses before building so the frontend bundle and auth settings point at the proxied API:

```env
PLATFORM_SITE_ADDRESS="app.example.com"
ADMIN_SITE_ADDRESS="admin.example.com"
API_SITE_ADDRESS="api.example.com"
VITE_API_URL="https://api.example.com"
BETTER_AUTH_URL="https://api.example.com"
CLIENT_ORIGINS="https://app.example.com,https://admin.example.com"
```
