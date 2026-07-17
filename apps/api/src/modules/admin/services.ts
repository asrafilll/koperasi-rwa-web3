import { createHash } from "node:crypto";
import { chainConfig, getContractAddresses, getMemberSecurityConfig } from "@repo/config";
import { getAddress } from "viem";
import { prisma } from "../../utils/prisma";
import { serializeBigInts } from "../../utils/serialization";
import { encryptMemberNumber, hashMemberNumber } from "../members/crypto";

export class MemberIdentityLockedError extends Error {
  constructor() {
    super("An onchain-linked member identity hash cannot be replaced.");
    this.name = "MemberIdentityLockedError";
  }
}

export async function createAssetDraft(input: {
  title: string;
  description: string;
  location: string;
  metadataUri: string;
  targetAmount: string;
  fundingDeadline: string;
}) {
  const addresses = getContractAddresses();
  const asset = await prisma.asset.create({
    data: {
      chainId: chainConfig.chainId,
      description: input.description,
      fundingDeadline: new Date(input.fundingDeadline),
      location: input.location,
      metadataUri: input.metadataUri,
      poolAddress: addresses.assetPool,
      targetAmount: BigInt(input.targetAmount),
      title: input.title,
    },
  });
  return serializeBigInts({ asset });
}

export async function createMemberRecord(input: {
  walletAddress: string;
  memberNumber: string;
  displayName: string;
  contactEmail?: string;
}) {
  const address = getAddress(input.walletAddress);
  const addresses = getContractAddresses();
  const security = getMemberSecurityConfig();
  const encrypted = encryptMemberNumber(input.memberNumber, security.encryptionKey);
  const memberIdHash = hashMemberNumber(input.memberNumber, security.memberIdHashSalt);
  const identity = {
    chainId: chainConfig.chainId,
    registryAddress: addresses.registry,
    walletAddress: address,
  };
  const existing = await prisma.member.findUnique({
    where: { chainId_registryAddress_walletAddress: identity },
  });
  if (existing?.sourceTxHash && existing.memberIdHash !== memberIdHash) {
    throw new MemberIdentityLockedError();
  }
  const wallet = await prisma.walletAddress.findUnique({
    where: { address_chainId: { address, chainId: chainConfig.chainId } },
  });
  const member = await prisma.member.upsert({
    create: {
      chainId: chainConfig.chainId,
      contactEmail: input.contactEmail,
      displayName: input.displayName,
      encryptedMemberNumber: encrypted.ciphertext,
      encryptionAuthTag: encrypted.authTag,
      encryptionIv: encrypted.iv,
      memberIdHash,
      registryAddress: addresses.registry,
      userId: wallet?.userId,
      walletAddress: address,
    },
    update: {
      contactEmail: input.contactEmail,
      displayName: input.displayName,
      encryptedMemberNumber: encrypted.ciphertext,
      encryptionAuthTag: encrypted.authTag,
      encryptionIv: encrypted.iv,
      memberIdHash,
      userId: wallet?.userId,
    },
    where: {
      chainId_registryAddress_walletAddress: {
        ...identity,
      },
    },
  });
  return {
    member: {
      id: member.id,
      memberIdHash: member.memberIdHash,
      status: member.status,
      walletAddress: member.walletAddress,
    },
  };
}

export async function createRevenueReport(
  assetDbId: string,
  input: {
    periodStart: string;
    periodEnd: string;
    grossRevenue: string;
    operatingCosts: string;
    distributableRevenue: string;
    notes?: string;
  },
) {
  const canonical = JSON.stringify({ assetDbId, ...input });
  const reportHash = `0x${createHash("sha256").update(canonical).digest("hex")}`;
  const report = await prisma.revenueReport.create({
    data: {
      assetDbId,
      distributableRevenue: BigInt(input.distributableRevenue),
      grossRevenue: BigInt(input.grossRevenue),
      notes: input.notes,
      operatingCosts: BigInt(input.operatingCosts),
      periodEnd: new Date(input.periodEnd),
      periodStart: new Date(input.periodStart),
      reportHash,
    },
  });
  return serializeBigInts({ report });
}
