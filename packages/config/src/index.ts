import type { StorageConfig } from "@repo/storage";
import type { TelemetryConfig, TelemetryExporter } from "@repo/telemetry";
import { z } from "zod";
import type { ContractAddress, ContractAddresses } from "@repo/chain";

export type RuntimeEnv = "development" | "test" | "production";
export type LogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";

const defaultClientOrigins = "http://localhost:3000,http://localhost:4000";
const defaultDatabaseUrl =
  "postgresql://postgres:postgres@localhost:15432/monorepo_template?schema=public";
const defaultBetterAuthUrl = "http://localhost:8000";
const defaultBetterAuthSecret = "dev-change-me";
const productionSecretMinimumLength = 32;
const addressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/);

const runtimeEnvSchema = z.enum(["development", "test", "production"]).default("development");
const logLevelSchema = z
  .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
  .default("info");
const telemetryExporterSchema = z.enum(["console", "otlp"]).default("console");
const optionalStringSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().optional(),
);
const booleanSchema = z.preprocess((value) => {
  if (typeof value !== "string") {
    return value;
  }

  const normalizedValue = value.trim().toLowerCase();

  if (["1", "true", "yes", "on"].includes(normalizedValue)) {
    return true;
  }

  if (["0", "false", "no", "off"].includes(normalizedValue)) {
    return false;
  }

  return value;
}, z.boolean());

const serverEnvSchema = z
  .object({
    NODE_ENV: runtimeEnvSchema,
    API_PORT: z.coerce.number().int().positive().default(8000),
    AUTH_SECRET: optionalStringSchema,
    BETTER_AUTH_SECRET: optionalStringSchema,
    BETTER_AUTH_URL: z.string().trim().url().default(defaultBetterAuthUrl),
    CLIENT_ORIGINS: z.string().trim().min(1).default(defaultClientOrigins),
    CHAIN_ID: z.coerce.number().int().positive().default(31337),
    CHAIN_RPC_URL: z.string().trim().url().default("http://127.0.0.1:8545"),
    CHAIN_PUBLIC_RPC_URL: optionalStringSchema,
    MOCK_USD_ADDRESS: optionalStringSchema,
    REGISTRY_ADDRESS: optionalStringSchema,
    ASSET_POOL_ADDRESS: optionalStringSchema,
    INDEXER_CONFIRMATIONS: z.coerce.number().int().min(0).default(2),
    INDEXER_START_BLOCK: z.coerce.bigint().nonnegative().default(0n),
    INDEXER_REORG_WINDOW: z.coerce.number().int().positive().default(24),
    INDEXER_INTERVAL_MS: z.coerce.number().int().min(1000).default(5000),
    MEMBER_ID_HASH_SALT: optionalStringSchema,
    MEMBER_DATA_ENCRYPTION_KEY: optionalStringSchema,
    DATABASE_URL: z.string().trim().min(1).default(defaultDatabaseUrl),
    ENABLE_TELEMETRY: booleanSchema.default(false),
    LOG_LEVEL: logLevelSchema,
    REDIS_URL: z.string().trim().min(1).default("redis://localhost:16379"),
    TELEMETRY_API_KEY: optionalStringSchema,
    TELEMETRY_API_KEY_HEADER: z.string().trim().min(1).default("authorization"),
    TELEMETRY_EXPORTER: telemetryExporterSchema,
    TELEMETRY_EXPORTER_OTLP_ENDPOINT: optionalStringSchema,
    TELEMETRY_EXPORTER_OTLP_METRICS_ENDPOINT: optionalStringSchema,
    TELEMETRY_SERVICE_NAMESPACE: optionalStringSchema,
  })
  .superRefine((env, context) => {
    const betterAuthSecret = env.BETTER_AUTH_SECRET ?? env.AUTH_SECRET ?? defaultBetterAuthSecret;

    if (env.NODE_ENV !== "production") {
      return;
    }

    if (betterAuthSecret === defaultBetterAuthSecret) {
      context.addIssue({
        code: "custom",
        message: "BETTER_AUTH_SECRET must be changed in production.",
        path: ["BETTER_AUTH_SECRET"],
      });
    }

    if (betterAuthSecret.length < productionSecretMinimumLength) {
      context.addIssue({
        code: "custom",
        message: `BETTER_AUTH_SECRET must be at least ${productionSecretMinimumLength} characters in production.`,
        path: ["BETTER_AUTH_SECRET"],
      });
    }
  });

const storageEnvSchema = z.object({
  S3_ACCESS_KEY_ID: z.string().trim().min(1),
  S3_BUCKET: z.string().trim().min(1),
  S3_ENDPOINT: optionalStringSchema,
  S3_FORCE_PATH_STYLE: booleanSchema.default(true),
  S3_PUBLIC_BASE_URL: optionalStringSchema,
  S3_REGION: z.string().trim().min(1).default("auto"),
  S3_SECRET_ACCESS_KEY: z.string().trim().min(1),
});

export function parseServerEnv(environment: NodeJS.ProcessEnv) {
  return serverEnvSchema.parse(environment);
}

export const env = parseServerEnv(process.env);

export const appConfig = {
  nodeEnv: env.NODE_ENV,
  isProduction: env.NODE_ENV === "production",
} as const;

export const apiConfig = {
  port: env.API_PORT,
  clientOrigins: parseCsv(env.CLIENT_ORIGINS),
} as const;

export const betterAuthConfig = {
  secret: env.BETTER_AUTH_SECRET ?? env.AUTH_SECRET ?? defaultBetterAuthSecret,
  trustedOrigins: parseCsv(env.CLIENT_ORIGINS),
  url: env.BETTER_AUTH_URL,
  siweDomain: new URL(env.BETTER_AUTH_URL).host,
} as const;

export const chainConfig = {
  chainId: env.CHAIN_ID,
  publicRpcUrl: env.CHAIN_PUBLIC_RPC_URL ?? null,
  rpcUrl: env.CHAIN_RPC_URL,
} as const;

export const indexerConfig = {
  confirmations: env.INDEXER_CONFIRMATIONS,
  intervalMs: env.INDEXER_INTERVAL_MS,
  reorgWindow: env.INDEXER_REORG_WINDOW,
  startBlock: env.INDEXER_START_BLOCK,
} as const;

export function getContractAddresses(): ContractAddresses {
  return {
    assetPool: parseAddress("ASSET_POOL_ADDRESS", env.ASSET_POOL_ADDRESS),
    mockUsd: parseAddress("MOCK_USD_ADDRESS", env.MOCK_USD_ADDRESS),
    registry: parseAddress("REGISTRY_ADDRESS", env.REGISTRY_ADDRESS),
  };
}

export function getMemberSecurityConfig() {
  const encryptionKey = env.MEMBER_DATA_ENCRYPTION_KEY;
  const memberIdHashSalt = env.MEMBER_ID_HASH_SALT;

  if (!encryptionKey || !memberIdHashSalt) {
    throw new Error(
      "MEMBER_DATA_ENCRYPTION_KEY and MEMBER_ID_HASH_SALT are required for member records.",
    );
  }

  const decodedKey = Buffer.from(encryptionKey, "base64");
  if (decodedKey.byteLength !== 32) {
    throw new Error("MEMBER_DATA_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }

  if (memberIdHashSalt.length < 32) {
    throw new Error("MEMBER_ID_HASH_SALT must be at least 32 characters.");
  }

  return { encryptionKey: decodedKey, memberIdHashSalt } as const;
}

export const databaseConfig = {
  url: env.DATABASE_URL,
} as const;

export const redisConfig = {
  url: env.REDIS_URL,
} as const;

export const loggerConfig = {
  environment: env.NODE_ENV,
  level: env.LOG_LEVEL,
} as const;

export const telemetryConfig = {
  apiKey: env.TELEMETRY_API_KEY,
  apiKeyHeader: env.TELEMETRY_API_KEY_HEADER,
  enabled: env.ENABLE_TELEMETRY,
  environment: env.NODE_ENV,
  exporter: env.TELEMETRY_EXPORTER as TelemetryExporter,
  otlpEndpoint: env.TELEMETRY_EXPORTER_OTLP_ENDPOINT,
  otlpMetricsEndpoint: env.TELEMETRY_EXPORTER_OTLP_METRICS_ENDPOINT,
  serviceNamespace: env.TELEMETRY_SERVICE_NAMESPACE,
} satisfies TelemetryConfig;

export function getStorageConfig(): StorageConfig {
  const storageEnv = storageEnvSchema.parse(process.env);

  return {
    accessKeyId: storageEnv.S3_ACCESS_KEY_ID,
    bucket: storageEnv.S3_BUCKET,
    endpoint: storageEnv.S3_ENDPOINT,
    forcePathStyle: storageEnv.S3_FORCE_PATH_STYLE,
    publicBaseUrl: storageEnv.S3_PUBLIC_BASE_URL,
    region: storageEnv.S3_REGION,
    secretAccessKey: storageEnv.S3_SECRET_ACCESS_KEY,
  };
}

function parseCsv(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseAddress(name: string, value: string | undefined): ContractAddress {
  const result = addressSchema.safeParse(value);
  if (!result.success) {
    throw new Error(`${name} must be configured as a valid EVM address.`);
  }

  return result.data as ContractAddress;
}
