import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import type { AuthVariables } from "../auth/middleware";
import { activityQuerySchema, assetParamsSchema, assetsQuerySchema } from "./schema";
import {
  getAsset,
  getAssetActivity,
  getAssetDistributions,
  getAssetDocuments,
  listAssets,
} from "./services";

export const assetsRouter = new Hono<{ Variables: AuthVariables }>()
  .get("/", zValidator("query", assetsQuerySchema), async (c) =>
    c.json(await listAssets(c.req.valid("query")), 200),
  )
  .get("/:id", zValidator("param", assetParamsSchema), async (c) => {
    const result = await getAsset(c.req.valid("param").id);
    return result ? c.json(result, 200) : c.json({ error: "not_found" }, 404);
  })
  .get(
    "/:id/activity",
    zValidator("param", assetParamsSchema),
    zValidator("query", activityQuerySchema),
    async (c) => c.json(await getAssetActivity(c.req.valid("param").id, c.req.valid("query")), 200),
  )
  .get("/:id/documents", zValidator("param", assetParamsSchema), async (c) =>
    c.json(await getAssetDocuments(c.req.valid("param").id), 200),
  )
  .get("/:id/distributions", zValidator("param", assetParamsSchema), async (c) =>
    c.json(await getAssetDistributions(c.req.valid("param").id), 200),
  );
