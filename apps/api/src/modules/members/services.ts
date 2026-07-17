import { cooperativeRegistryAbi } from "@repo/chain";
import { getContractAddresses } from "@repo/config";
import { prisma } from "../../utils/prisma";
import { publicClient } from "../../utils/chain";
import { serializeBigInts } from "../../utils/serialization";
import { resolveMemberForUser } from "./resolve";

export async function getMemberProfile(userId: string, walletAddress: string) {
  const member = await resolveMemberForUser(userId, { walletAddress });
  if (!member) return null;

  let chainState: unknown = null;
  try {
    chainState = await publicClient.readContract({
      abi: cooperativeRegistryAbi,
      address: getContractAddresses().registry,
      functionName: "getMember",
      args: [member.walletAddress as `0x${string}`],
    });
  } catch {
    chainState = null;
  }
  return serializeBigInts({
    chainState,
    member: {
      chainId: member.chainId,
      contactEmail: member.contactEmail,
      displayName: member.displayName,
      id: member.id,
      memberIdHash: member.memberIdHash,
      registeredAt: member.registeredAt,
      status: member.status,
      walletAddress: member.walletAddress,
    },
  });
}

export async function getParticipations(userId: string, walletAddress: string) {
  const member = await resolveMemberForUser(userId, { walletAddress });
  if (!member) return null;
  const contributions = await prisma.contribution.findMany({
    orderBy: { blockNumber: "desc" },
    select: {
      amount: true,
      asset: { select: { assetId: true, id: true, status: true, title: true } },
      blockNumber: true,
      blockTimestamp: true,
      logIndex: true,
      transactionHash: true,
    },
    where: { memberAddress: member.walletAddress },
  });
  return serializeBigInts({ contributions });
}

export async function getClaims(userId: string, walletAddress: string) {
  const member = await resolveMemberForUser(userId, { walletAddress });
  if (!member) return null;
  const claims = await prisma.revenueClaim.findMany({
    orderBy: { blockNumber: "desc" },
    select: {
      amount: true,
      asset: { select: { assetId: true, id: true, status: true, title: true } },
      blockNumber: true,
      blockTimestamp: true,
      logIndex: true,
      transactionHash: true,
    },
    where: { memberAddress: member.walletAddress },
  });
  return serializeBigInts({ claims });
}
