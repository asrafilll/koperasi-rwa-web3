import { createStorage } from "@repo/storage";
import { getStorageConfig } from "@repo/config";
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import type { AuthVariables } from "../auth/middleware";
import { requireAdmin, requireMember, requireUser, requireWallet } from "../auth/middleware";
import { prisma } from "../../utils/prisma";
import { documentParamsSchema } from "./schema";
import { getClaims, getMemberProfile, getParticipations } from "./services";

export const membersRouter = new Hono<{ Variables: AuthVariables }>()
  .get("/me", async (c) => {
    const wallet = requireWallet(c);
    if (!wallet) return c.json({ error: "wallet_session_required" }, 401);
    const result = await getMemberProfile(wallet.user.id, wallet.address);
    return result ? c.json(result, 200) : c.json({ error: "not_a_member" }, 404);
  })
  .get("/me/participations", async (c) => {
    const wallet = requireWallet(c);
    if (!wallet) return c.json({ error: "wallet_session_required" }, 401);
    const result = await getParticipations(wallet.user.id, wallet.address);
    return result ? c.json(result, 200) : c.json({ error: "not_a_member" }, 404);
  })
  .get("/me/claims", async (c) => {
    const wallet = requireWallet(c);
    if (!wallet) return c.json({ error: "wallet_session_required" }, 401);
    const result = await getClaims(wallet.user.id, wallet.address);
    return result ? c.json(result, 200) : c.json({ error: "not_a_member" }, 404);
  })
  .get("/documents/:id/download", zValidator("param", documentParamsSchema), async (c) => {
    const user = requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const allowed = requireAdmin(c) ?? (await requireMember(c));
    if (!allowed) return c.json({ error: "forbidden" }, 403);
    const document = await prisma.assetDocument.findUnique({
      where: { id: c.req.valid("param").id },
    });
    if (!document?.storageKey) return c.json({ error: "not_found" }, 404);
    const url = await createStorage(getStorageConfig()).getSignedGetObjectUrl({
      expiresIn: 300,
      key: document.storageKey,
      responseContentDisposition: `attachment; filename="${safeFilename(document.originalName)}"`,
      responseContentType: document.contentType ?? undefined,
    });
    return c.json({ expiresIn: 300, url }, 200);
  });

function safeFilename(value: string | null) {
  return (value ?? "document").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
}
