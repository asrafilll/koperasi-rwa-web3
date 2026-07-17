import { apiConfig, chainConfig, getContractAddresses } from "@repo/config";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { auth } from "./modules/auth/auth";
import { type AuthVariables, loadAuthSession } from "./modules/auth/middleware";
import { profileRouter } from "./modules/profile/router";
import { usersRouter } from "./modules/users/router";
import { assetsRouter } from "./modules/assets/router";
import { membersRouter } from "./modules/members/router";
import { adminRouter } from "./modules/admin/router";
import { requireAdmin } from "./modules/auth/middleware";
import { prisma } from "./utils/prisma";

export const app = new Hono<{ Variables: AuthVariables }>()
  .use(
    "*",
    cors({
      allowHeaders: ["Content-Type", "Authorization"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
      origin: (origin) => (apiConfig.clientOrigins.includes(origin) ? origin : null),
    }),
  )
  .use("*", loadAuthSession)
  .get("/health", (c) => {
    return c.json({ ok: true, service: "api" }, 200);
  })
  .get("/config", (c) => {
    let addresses = null;
    try {
      addresses = getContractAddresses();
    } catch {
      addresses = null;
    }
    return c.json(
      {
        addresses,
        chainId: chainConfig.chainId,
        configured: addresses !== null,
        disclaimer:
          "Testnet simulation only. mUSD and onchain records have no monetary value and do not create legal membership, securities, asset ownership, or rights to income.",
        publicRpcUrl: chainConfig.publicRpcUrl,
      },
      200,
    );
  })
  .get("/session", (c) => {
    const user = c.get("user");
    const session = c.get("session");

    if (!user || !session) {
      return c.json({ error: "unauthorized" }, 401);
    }

    return c.json({ session, user }, 200);
  })
  .on(["POST", "GET"], "/api/auth/*", (c) => {
    return auth.handler(c.req.raw);
  })
  .route("/profile", profileRouter)
  .route("/users", usersRouter)
  .route("/assets", assetsRouter)
  .route("/members", membersRouter)
  .route("/admin", adminRouter)
  .get("/internal/indexer/status", async (c) => {
    if (!requireAdmin(c)) return c.json({ error: "forbidden" }, 403);
    const states = await prisma.indexerState.findMany({
      orderBy: [{ chainId: "asc" }, { contractAddress: "asc" }],
    });
    return c.json(
      {
        states: states.map((state) => ({
          ...state,
          lastFinalizedBlock: state.lastFinalizedBlock.toString(),
          lastProcessedBlock: state.lastProcessedBlock.toString(),
        })),
      },
      200,
    );
  });

export type AppType = typeof app;
