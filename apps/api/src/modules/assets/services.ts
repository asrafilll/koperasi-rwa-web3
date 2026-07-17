import { cooperativeAssetPoolAbi } from "@repo/chain";
import { chainConfig, getContractAddresses } from "@repo/config";
import { prisma } from "../../utils/prisma";
import { serializeBigInts } from "../../utils/serialization";
import { publicClient } from "../../utils/chain";

export async function listAssets(input: {
  cursor?: string;
  limit: number;
  status?: "Funding" | "Funded" | "Failed" | "Active" | "Closed";
}) {
  const rows = await prisma.asset.findMany({
    cursor: input.cursor ? { id: input.cursor } : undefined,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: input.cursor ? 1 : 0,
    take: input.limit + 1,
    where: input.status ? { status: input.status } : { status: { not: "Draft" } },
  });
  const assets = rows.slice(0, input.limit);
  return serializeBigInts({
    assets: assets.map(toPublicAsset),
    nextCursor: rows.length > input.limit ? (assets.at(-1)?.id ?? null) : null,
  });
}

export async function getAsset(id: string) {
  const asset = await prisma.asset.findUnique({ where: { id } });
  if (!asset || asset.status === "Draft") {
    return null;
  }

  let chainState: unknown = null;
  if (asset.assetId !== null) {
    try {
      chainState = await publicClient.readContract({
        abi: cooperativeAssetPoolAbi,
        address: getContractAddresses().assetPool,
        functionName: "getAsset",
        args: [asset.assetId],
      });
    } catch {
      chainState = null;
    }
  }

  return serializeBigInts({
    asset: toPublicAsset(asset),
    chainId: chainConfig.chainId,
    chainState,
  });
}

export async function getAssetActivity(id: string, input: { cursor?: string; limit: number }) {
  const asset = await prisma.asset.findUnique({ where: { id } });
  if (!asset || asset.assetId === null) return { activity: [], nextCursor: null };
  const rows = await prisma.indexedEvent.findMany({
    cursor: input.cursor ? { id: input.cursor } : undefined,
    orderBy: [{ blockNumber: "desc" }, { logIndex: "desc" }],
    select: {
      args: true,
      blockNumber: true,
      blockTimestamp: true,
      eventName: true,
      id: true,
      logIndex: true,
      transactionHash: true,
    },
    skip: input.cursor ? 1 : 0,
    take: input.limit + 1,
    where: {
      args: { equals: asset.assetId.toString(), path: ["assetId"] },
      chainId: asset.chainId,
      contractAddress: asset.poolAddress,
    },
  });
  const activity = rows.slice(0, input.limit);
  return serializeBigInts({
    activity,
    nextCursor: rows.length > input.limit ? (activity.at(-1)?.id ?? null) : null,
  });
}

export async function getAssetDocuments(id: string) {
  const documents = await prisma.assetDocument.findMany({
    orderBy: { createdAt: "desc" },
    where: { assetDbId: id, sourceTxHash: { not: null } },
    select: {
      id: true,
      contentHash: true,
      contentType: true,
      createdAt: true,
      documentType: true,
      registeredAt: true,
      sizeBytes: true,
      sourceTxHash: true,
    },
  });
  return { documents };
}

export async function getAssetDistributions(id: string) {
  const [reports, claims] = await Promise.all([
    prisma.revenueReport.findMany({
      where: { assetDbId: id, sourceTxHash: { not: null } },
      orderBy: { periodEnd: "desc" },
    }),
    prisma.revenueClaim.findMany({ where: { assetDbId: id }, orderBy: { blockNumber: "desc" } }),
  ]);
  return serializeBigInts({ reports, claims });
}

function toPublicAsset(asset: {
  id: string;
  assetId: bigint | null;
  title: string;
  description: string;
  location: string;
  metadataUri: string;
  imageKey: string | null;
  status: string;
  targetAmount: bigint;
  totalContributed: bigint;
  totalRevenueDeposited: bigint;
  totalRevenueClaimed: bigint;
  fundingDeadline: Date;
  activatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    activatedAt: asset.activatedAt,
    assetId: asset.assetId,
    createdAt: asset.createdAt,
    description: asset.description,
    fundingDeadline: asset.fundingDeadline,
    id: asset.id,
    imageAvailable: asset.imageKey !== null,
    location: asset.location,
    metadataUri: asset.metadataUri,
    status: asset.status,
    targetAmount: asset.targetAmount,
    title: asset.title,
    totalContributed: asset.totalContributed,
    totalRevenueClaimed: asset.totalRevenueClaimed,
    totalRevenueDeposited: asset.totalRevenueDeposited,
    updatedAt: asset.updatedAt,
  };
}
