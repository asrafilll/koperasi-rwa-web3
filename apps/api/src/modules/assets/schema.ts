import { z } from "zod";

export const assetsQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(["Funding", "Funded", "Failed", "Active", "Closed"]).optional(),
});

export const assetParamsSchema = z.object({ id: z.string().min(1).max(64) });

export const activityQuerySchema = z.object({
  cursor: z.string().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
