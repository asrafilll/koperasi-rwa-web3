import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AuthVariables } from "../auth/middleware";
import { requireAdmin } from "../auth/middleware";
import { InvalidDocumentError, maximumDocumentBytes, uploadAssetDocument } from "./documents";
import {
  assetIdParamsSchema,
  createAssetSchema,
  createMemberSchema,
  createRevenueReportSchema,
} from "./schema";
import {
  createAssetDraft,
  createMemberRecord,
  createRevenueReport,
  MemberIdentityLockedError,
} from "./services";

export const adminRouter = new Hono<{ Variables: AuthVariables }>()
  .use("*", async (c, next) => {
    if (!requireAdmin(c)) return c.json({ error: "forbidden" }, 403);
    await next();
  })
  .post("/assets", zValidator("json", createAssetSchema), async (c) =>
    c.json(await createAssetDraft(c.req.valid("json")), 201),
  )
  .post("/members", zValidator("json", createMemberSchema), async (c) => {
    try {
      return c.json(await createMemberRecord(c.req.valid("json")), 201);
    } catch (error) {
      if (error instanceof MemberIdentityLockedError) {
        return c.json({ error: "member_identity_locked" }, 409);
      }
      throw error;
    }
  })
  .post(
    "/assets/:id/revenue-reports",
    zValidator("param", assetIdParamsSchema),
    zValidator("json", createRevenueReportSchema),
    async (c) =>
      c.json(await createRevenueReport(c.req.valid("param").id, c.req.valid("json")), 201),
  )
  .post(
    "/assets/:id/documents",
    zValidator("param", assetIdParamsSchema),
    bodyLimit({
      maxSize: maximumDocumentBytes + 64 * 1024,
      onError: (c) => c.json({ error: "request_too_large" }, 413),
    }),
    async (c) => {
      const user = requireAdmin(c);
      if (!user) return c.json({ error: "forbidden" }, 403);
      const body = await c.req.parseBody();
      const file = body.file;
      const documentType = body.documentType;
      if (!(file instanceof File) || typeof documentType !== "string") {
        return c.json({ error: "file_and_document_type_required" }, 400);
      }
      const normalizedType = documentType.trim().toLowerCase();
      if (!/^[a-z][a-z0-9_-]{1,31}$/.test(normalizedType)) {
        return c.json({ error: "invalid_document_type" }, 400);
      }
      try {
        const document = await uploadAssetDocument({
          assetDbId: c.req.valid("param").id,
          documentType: normalizedType,
          file,
          uploaderUserId: user.id,
        });
        return c.json(
          {
            document: {
              contentHash: document.contentHash,
              documentType: document.documentType,
              id: document.id,
              sizeBytes: document.sizeBytes,
            },
          },
          201,
        );
      } catch (error) {
        if (error instanceof InvalidDocumentError) return c.json({ error: error.message }, 400);
        throw error;
      }
    },
  );
