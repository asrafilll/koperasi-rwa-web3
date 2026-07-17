import { randomBytes } from "node:crypto";
import { betterAuthConfig, chainConfig } from "@repo/config";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin, siwe } from "better-auth/plugins";
import { getAddress, verifyMessage } from "viem";
import { prisma } from "../../utils/prisma";

export const auth = betterAuth({
  appName: "KopAsset",
  baseURL: betterAuthConfig.url,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  databaseHooks: {
    session: {
      create: {
        before: async (session, context) => {
          if (context?.path !== "/siwe/verify") return;
          const body = context.body as Record<string, unknown> | undefined;
          if (typeof body?.walletAddress !== "string" || typeof body.chainId !== "number") return;
          return {
            data: {
              ...session,
              walletAddress: getAddress(body.walletAddress),
              walletChainId: body.chainId,
            },
          };
        },
      },
    },
  },
  emailAndPassword: {
    enabled: true,
  },
  plugins: [
    admin({
      adminRoles: ["admin"],
      defaultRole: "user",
    }),
    siwe({
      anonymous: true,
      domain: betterAuthConfig.siweDomain,
      emailDomainName: "wallet.kopasset.local",
      getNonce: async () => randomBytes(16).toString("hex"),
      verifyMessage: async ({ address, chainId, message, signature }) => {
        if (chainId !== chainConfig.chainId) {
          return false;
        }

        try {
          return await verifyMessage({
            address: address as `0x${string}`,
            message,
            signature: signature as `0x${string}`,
          });
        } catch {
          return false;
        }
      },
    }),
  ],
  session: {
    additionalFields: {
      walletAddress: { input: false, required: false, type: "string" },
      walletChainId: { input: false, required: false, type: "number" },
    },
  },
  secret: betterAuthConfig.secret,
  trustedOrigins: betterAuthConfig.trustedOrigins,
});

export type AuthSession = typeof auth.$Infer.Session.session;
export type AuthUser = typeof auth.$Infer.Session.user;
