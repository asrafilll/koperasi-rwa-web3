import { cooperativeRegistryAbi } from "@repo/chain";
import { chainConfig, getContractAddresses } from "@repo/config";
import { prisma } from "../../utils/prisma";
import { publicClient } from "../../utils/chain";

export async function resolveMemberForUser(
  userId: string,
  options: { requireOnchainMembership?: boolean; walletAddress?: string } = {},
) {
  const registryAddress = getContractAddresses().registry;
  const walletAddresses = options.walletAddress
    ? [options.walletAddress]
    : (
        await prisma.walletAddress.findMany({
          select: { address: true },
          where: { chainId: chainConfig.chainId, userId },
        })
      ).map((wallet) => wallet.address);
  const member = await prisma.member.findFirst({
    orderBy: { createdAt: "asc" },
    where: {
      chainId: chainConfig.chainId,
      registryAddress,
      ...(options.walletAddress
        ? { OR: [{ userId }, { userId: null }], walletAddress: options.walletAddress }
        : {
            OR: [
              { userId },
              ...(walletAddresses.length > 0 ? [{ walletAddress: { in: walletAddresses } }] : []),
            ],
          }),
    },
  });
  if (!member) return null;

  if (!member.userId && walletAddresses.includes(member.walletAddress)) {
    await prisma.member.update({ data: { userId }, where: { id: member.id } });
  }

  if (!options.requireOnchainMembership) return member;

  try {
    const chainMember = await publicClient.readContract({
      abi: cooperativeRegistryAbi,
      address: registryAddress,
      functionName: "getMember",
      args: [member.walletAddress as `0x${string}`],
    });
    return chainMember.status === 0 ? null : member;
  } catch {
    return null;
  }
}
