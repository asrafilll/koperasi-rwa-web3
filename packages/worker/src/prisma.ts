import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { databaseConfig } from "@repo/config";

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseConfig.url }),
});
