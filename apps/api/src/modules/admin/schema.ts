import { z } from "zod";

const addressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/);
const tokenAmountSchema = z
  .string()
  .regex(/^[1-9][0-9]*$/)
  .max(39);

export const createAssetSchema = z.object({
  description: z.string().trim().min(20).max(4_000),
  fundingDeadline: z.iso.datetime(),
  location: z.string().trim().min(2).max(160),
  metadataUri: z.string().trim().min(1).max(500),
  targetAmount: tokenAmountSchema,
  title: z.string().trim().min(3).max(120),
});

export const createMemberSchema = z.object({
  contactEmail: z.email().optional(),
  displayName: z.string().trim().min(2).max(120),
  memberNumber: z.string().trim().min(4).max(120),
  walletAddress: addressSchema,
});

export const createRevenueReportSchema = z
  .object({
    distributableRevenue: tokenAmountSchema,
    grossRevenue: tokenAmountSchema,
    notes: z.string().trim().max(2_000).optional(),
    operatingCosts: z
      .string()
      .regex(/^[0-9]+$/)
      .max(39),
    periodEnd: z.iso.datetime(),
    periodStart: z.iso.datetime(),
  })
  .refine((input) => new Date(input.periodStart) <= new Date(input.periodEnd), {
    message: "periodStart must not be after periodEnd",
    path: ["periodEnd"],
  })
  .refine(
    (input) =>
      BigInt(input.operatingCosts) + BigInt(input.distributableRevenue) <=
      BigInt(input.grossRevenue),
    {
      message: "operatingCosts plus distributableRevenue cannot exceed grossRevenue",
      path: ["distributableRevenue"],
    },
  );

export const assetIdParamsSchema = z.object({ id: z.string().min(1).max(64) });
