import { loggerConfig } from "@repo/config";
import { createLogger } from "@repo/logger";

export const logger = createLogger({ ...loggerConfig, service: "worker" });
