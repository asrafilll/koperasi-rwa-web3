import type { Prisma } from "@prisma/client";
import {
  cooperativeAssetPoolAbi,
  cooperativeRegistryAbi,
  createKopAssetPublicClient,
  mockUsdAbi,
  type ContractAddress,
} from "@repo/chain";
import { chainConfig, getContractAddresses, indexerConfig } from "@repo/config";
import { getTelemetryMeter } from "@repo/telemetry";
import { getAddress, hexToString, type Hex, type Log } from "viem";
import { logger } from "./logger";
import { prisma } from "./prisma";

const publicClient = createKopAssetPublicClient(chainConfig);
const batchSize = 2_000n;
const indexerLagGauge = getTelemetryMeter("@repo/worker").createGauge(
  "kopasset.indexer.lag_blocks",
  { description: "Difference between the latest and finalized chain blocks", unit: "blocks" },
);

type EventLog = Log<bigint, number, false> & {
  eventName: string;
  args: Record<string, unknown>;
};

type EventContext = {
  address: ContractAddress;
  blockHash: `0x${string}`;
  blockNumber: bigint;
  blockTimestamp: Date;
  eventName: string;
  logIndex: number;
  transactionHash: `0x${string}`;
  args: Record<string, unknown>;
};

function createSources() {
  const addresses = getContractAddresses();
  return [
    { abi: cooperativeRegistryAbi, address: addresses.registry, name: "registry" },
    { abi: cooperativeAssetPoolAbi, address: addresses.assetPool, name: "asset-pool" },
    { abi: mockUsdAbi, address: addresses.mockUsd, name: "mock-usd" },
  ] as const;
}

type IndexerSource = ReturnType<typeof createSources>[number];
type SourceLog = { log: EventLog; source: IndexerSource };

export async function syncIndexer() {
  const sources = createSources();
  const latestBlock = await publicClient.getBlockNumber();
  const finalizedBlock =
    latestBlock > BigInt(indexerConfig.confirmations)
      ? latestBlock - BigInt(indexerConfig.confirmations)
      : 0n;

  await resetIfCursorChanged(sources);
  let fromBlock = await getSyncStartBlock(sources, finalizedBlock);

  while (fromBlock <= finalizedBlock) {
    const toBlock = minBigInt(fromBlock + batchSize - 1n, finalizedBlock);
    await syncBlockRange(sources, fromBlock, toBlock, finalizedBlock);
    fromBlock = toBlock + 1n;
  }

  await touchIndexerHealth(sources, finalizedBlock);
  logSyncComplete(sources, finalizedBlock, latestBlock);

  return { finalizedBlock, latestBlock };
}

async function resetIfCursorChanged(sources: readonly IndexerSource[]) {
  const cursorsAreCanonical = await Promise.all(
    sources.map((source) => isCursorCanonical(source.address)),
  );
  if (cursorsAreCanonical.includes(false)) await resetIndexer();
}

async function getSyncStartBlock(sources: readonly IndexerSource[], finalizedBlock: bigint) {
  const states = await Promise.all(
    sources.map((source) =>
      prisma.indexerState.findUnique({
        where: {
          chainId_contractAddress: {
            chainId: chainConfig.chainId,
            contractAddress: source.address,
          },
        },
      }),
    ),
  );
  const resumeBlock = states.reduce(
    (minimum, state) =>
      minBigInt(minimum, state ? state.lastProcessedBlock + 1n : indexerConfig.startBlock),
    finalizedBlock + 1n,
  );
  const reorgWindow = BigInt(indexerConfig.reorgWindow);
  const rewindBlock = resumeBlock > reorgWindow ? resumeBlock - reorgWindow : 0n;
  return maxBigInt(indexerConfig.startBlock, rewindBlock);
}

async function syncBlockRange(
  sources: readonly IndexerSource[],
  fromBlock: bigint,
  toBlock: bigint,
  finalizedBlock: bigint,
) {
  const logs = await getSourceLogs(sources, fromBlock, toBlock);
  await projectLogs(logs);
  await persistCursors(sources, toBlock, finalizedBlock);
}

async function getSourceLogs(
  sources: readonly IndexerSource[],
  fromBlock: bigint,
  toBlock: bigint,
) {
  const batches = await Promise.all(
    sources.map(async (source) => {
      const logs = (await publicClient.getContractEvents({
        abi: source.abi,
        address: source.address,
        fromBlock,
        toBlock,
      })) as EventLog[];
      return logs.map((log) => ({ log, source }));
    }),
  );
  return batches.flat().sort((a, b) => compareLogs(a.log, b.log));
}

async function projectLogs(logs: SourceLog[]) {
  const timestamps = new Map<string, Date>();
  for (const { log, source } of logs) {
    if (
      log.blockHash === null ||
      log.blockNumber === null ||
      log.logIndex === null ||
      log.transactionHash === null
    ) {
      continue;
    }
    let blockTimestamp = timestamps.get(log.blockHash);
    if (!blockTimestamp) {
      const block = await publicClient.getBlock({ blockHash: log.blockHash });
      blockTimestamp = new Date(Number(block.timestamp) * 1_000);
      timestamps.set(log.blockHash, blockTimestamp);
    }
    await projectEvent({
      address: source.address,
      args: log.args,
      blockHash: log.blockHash,
      blockNumber: log.blockNumber,
      blockTimestamp,
      eventName: log.eventName,
      logIndex: log.logIndex,
      transactionHash: log.transactionHash,
    });
  }
}

async function persistCursors(
  sources: readonly IndexerSource[],
  toBlock: bigint,
  finalizedBlock: bigint,
) {
  const cursorBlock = await publicClient.getBlock({ blockNumber: toBlock });
  await Promise.all(
    sources.map((source) =>
      prisma.indexerState.upsert({
        create: {
          chainId: chainConfig.chainId,
          contractAddress: source.address,
          cursorBlockHash: cursorBlock.hash,
          lastFinalizedBlock: finalizedBlock,
          lastProcessedBlock: toBlock,
        },
        update: {
          cursorBlockHash: cursorBlock.hash,
          lastError: null,
          lastFinalizedBlock: finalizedBlock,
          lastProcessedBlock: toBlock,
          lastRunAt: new Date(),
        },
        where: {
          chainId_contractAddress: {
            chainId: chainConfig.chainId,
            contractAddress: source.address,
          },
        },
      }),
    ),
  );
}

async function touchIndexerHealth(sources: readonly IndexerSource[], finalizedBlock: bigint) {
  await prisma.indexerState.updateMany({
    data: { lastError: null, lastFinalizedBlock: finalizedBlock, lastRunAt: new Date() },
    where: {
      chainId: chainConfig.chainId,
      contractAddress: { in: sources.map((source) => source.address) },
    },
  });
}

function logSyncComplete(
  sources: readonly IndexerSource[],
  finalizedBlock: bigint,
  latestBlock: bigint,
) {
  for (const source of sources) {
    indexerLagGauge.record(Number(latestBlock - finalizedBlock), {
      chainId: chainConfig.chainId,
      contract: source.name,
      contractAddress: source.address,
    });
    logger.info(
      {
        contract: source.name,
        finalizedBlock: finalizedBlock.toString(),
        lag: (latestBlock - finalizedBlock).toString(),
      },
      "Indexer source synchronized",
    );
  }
}

async function isCursorCanonical(address: ContractAddress) {
  const state = await prisma.indexerState.findUnique({
    where: {
      chainId_contractAddress: {
        chainId: chainConfig.chainId,
        contractAddress: address,
      },
    },
  });
  if (!state) return true;
  try {
    const block = await publicClient.getBlock({ blockNumber: state.lastProcessedBlock });
    return block.hash === state.cursorBlockHash;
  } catch {
    return false;
  }
}

export async function resetIndexer() {
  await prisma.$transaction(async (tx) => {
    await tx.assetDocument.deleteMany({ where: { storageKey: null } });
    await tx.assetDocument.updateMany({
      data: {
        registeredAt: null,
        sourceBlockNumber: null,
        sourceLogIndex: null,
        sourceTxHash: null,
      },
      where: { storageKey: { not: null } },
    });
    await tx.revenueReport.updateMany({
      data: { sourceBlockNumber: null, sourceLogIndex: null, sourceTxHash: null },
    });
    await tx.member.deleteMany({ where: { encryptedMemberNumber: null } });
    await tx.member.updateMany({
      data: {
        registeredAt: null,
        sourceBlockNumber: null,
        sourceLogIndex: null,
        sourceTxHash: null,
        status: "Pending",
      },
      where: { encryptedMemberNumber: { not: null } },
    });
    await tx.asset.deleteMany({ where: { offchainManaged: false } });
    await tx.asset.updateMany({
      data: {
        activatedAt: null,
        assetId: null,
        sourceBlockNumber: null,
        sourceLogIndex: null,
        sourceTxHash: null,
        status: "Draft",
        totalContributed: 0n,
        totalRevenueClaimed: 0n,
        totalRevenueDeposited: 0n,
      },
      where: { offchainManaged: true },
    });
    await tx.indexedEvent.deleteMany();
    await tx.indexerState.deleteMany();
  });
  logger.warn({ chainId: chainConfig.chainId }, "Indexer projections reset");
}

export async function projectEvent(event: EventContext) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.indexedEvent.findUnique({
      where: {
        chainId_transactionHash_logIndex: {
          chainId: chainConfig.chainId,
          logIndex: event.logIndex,
          transactionHash: event.transactionHash,
        },
      },
    });
    if (existing) return false;

    const indexedEvent = await tx.indexedEvent.create({
      data: {
        args: toJson(event.args),
        blockHash: event.blockHash,
        blockNumber: event.blockNumber,
        blockTimestamp: event.blockTimestamp,
        chainId: chainConfig.chainId,
        contractAddress: event.address,
        eventName: event.eventName,
        logIndex: event.logIndex,
        transactionHash: event.transactionHash,
      },
    });
    await applyProjection(tx, indexedEvent.id, event);
    return true;
  });
}

async function applyProjection(
  tx: Prisma.TransactionClient,
  indexedEventId: string,
  event: EventContext,
) {
  if (await applyMemberProjection(tx, event)) return;

  if (event.eventName === "AssetCreated") {
    await projectAssetCreated(tx, event);
    return;
  }

  const rawAssetId = event.args.assetId;
  if (typeof rawAssetId !== "bigint") return;
  const asset = await tx.asset.findUnique({
    where: {
      chainId_poolAddress_assetId: {
        assetId: rawAssetId,
        chainId: chainConfig.chainId,
        poolAddress: event.address,
      },
    },
  });
  if (!asset) throw new Error(`Asset ${rawAssetId} was not projected before ${event.eventName}.`);
  await applyAssetProjection(tx, indexedEventId, event, asset.id);
}

async function applyMemberProjection(tx: Prisma.TransactionClient, event: EventContext) {
  if (event.eventName === "MemberAdded") {
    const walletAddress = getAddress(stringArg(event.args, "account"));
    const wallet = await tx.walletAddress.findUnique({
      where: { address_chainId: { address: walletAddress, chainId: chainConfig.chainId } },
    });
    await tx.member.upsert({
      create: {
        chainId: chainConfig.chainId,
        memberIdHash: stringArg(event.args, "memberIdHash"),
        registeredAt: event.blockTimestamp,
        registryAddress: event.address,
        sourceBlockNumber: event.blockNumber,
        sourceLogIndex: event.logIndex,
        sourceTxHash: event.transactionHash,
        status: "Active",
        userId: wallet?.userId,
        walletAddress,
      },
      update: {
        memberIdHash: stringArg(event.args, "memberIdHash"),
        registeredAt: event.blockTimestamp,
        sourceBlockNumber: event.blockNumber,
        sourceLogIndex: event.logIndex,
        sourceTxHash: event.transactionHash,
        status: "Active",
        userId: wallet?.userId,
      },
      where: {
        chainId_registryAddress_walletAddress: {
          chainId: chainConfig.chainId,
          registryAddress: event.address,
          walletAddress,
        },
      },
    });
    return true;
  }

  if (event.eventName === "MemberSuspended" || event.eventName === "MemberActivated") {
    await tx.member.updateMany({
      data: { status: event.eventName === "MemberSuspended" ? "Suspended" : "Active" },
      where: {
        chainId: chainConfig.chainId,
        registryAddress: event.address,
        walletAddress: getAddress(stringArg(event.args, "account")),
      },
    });
    return true;
  }
  return false;
}

async function applyAssetProjection(
  tx: Prisma.TransactionClient,
  indexedEventId: string,
  event: EventContext,
  assetDbId: string,
) {
  if (event.eventName === "ContributionMade") {
    await tx.contribution.create({
      data: financialEventData(assetDbId, indexedEventId, event, "contributor"),
    });
    await tx.asset.update({
      data: { totalContributed: bigintArg(event.args, "totalContributed") },
      where: { id: assetDbId },
    });
  } else if (event.eventName === "AssetFunded") {
    await tx.asset.update({ data: { status: "Funded" }, where: { id: assetDbId } });
  } else if (event.eventName === "CampaignFailed") {
    await tx.asset.update({ data: { status: "Failed" }, where: { id: assetDbId } });
  } else if (event.eventName === "ContributionRefunded") {
    const amount = bigintArg(event.args, "amount");
    await tx.refund.create({
      data: financialEventData(assetDbId, indexedEventId, event, "member"),
    });
    await tx.asset.update({
      data: { totalContributed: { decrement: amount } },
      where: { id: assetDbId },
    });
  } else if (event.eventName === "AssetActivated") {
    await tx.asset.update({
      data: { activatedAt: event.blockTimestamp, status: "Active" },
      where: { id: assetDbId },
    });
    await registerDocument(tx, assetDbId, event, "acquisition");
  } else if (event.eventName === "AssetDocumentRegistered") {
    await registerDocument(
      tx,
      assetDbId,
      event,
      decodeDocumentType(stringArg(event.args, "documentType")),
    );
  } else if (event.eventName === "RevenueDeposited") {
    const amount = bigintArg(event.args, "amount");
    await tx.asset.update({
      data: { totalRevenueDeposited: { increment: amount } },
      where: { id: assetDbId },
    });
    await tx.revenueReport.updateMany({
      data: {
        sourceBlockNumber: event.blockNumber,
        sourceLogIndex: event.logIndex,
        sourceTxHash: event.transactionHash,
      },
      where: { assetDbId, reportHash: stringArg(event.args, "reportHash") },
    });
  } else if (event.eventName === "RevenueClaimed") {
    const amount = bigintArg(event.args, "amount");
    await tx.revenueClaim.create({
      data: financialEventData(assetDbId, indexedEventId, event, "member"),
    });
    await tx.asset.update({
      data: { totalRevenueClaimed: { increment: amount } },
      where: { id: assetDbId },
    });
  } else if (event.eventName === "AssetClosed") {
    await tx.asset.update({ data: { status: "Closed" }, where: { id: assetDbId } });
  }
}

async function projectAssetCreated(tx: Prisma.TransactionClient, event: EventContext) {
  const assetId = bigintArg(event.args, "assetId");
  const metadataUri = stringArg(event.args, "metadataURI");
  const draft = await tx.asset.findFirst({
    orderBy: { createdAt: "asc" },
    where: {
      assetId: null,
      chainId: chainConfig.chainId,
      metadataUri,
      poolAddress: event.address,
      status: "Draft",
    },
  });
  const data = {
    assetId,
    fundingDeadline: new Date(Number(bigintArg(event.args, "fundingDeadline")) * 1_000),
    sourceBlockNumber: event.blockNumber,
    sourceLogIndex: event.logIndex,
    sourceTxHash: event.transactionHash,
    status: "Funding" as const,
    targetAmount: bigintArg(event.args, "targetAmount"),
  };
  if (draft) {
    await tx.asset.update({ data, where: { id: draft.id } });
    return;
  }
  await tx.asset.create({
    data: {
      ...data,
      chainId: chainConfig.chainId,
      description: "Offchain asset metadata has not been published yet.",
      location: "Not specified",
      metadataUri,
      offchainManaged: false,
      poolAddress: event.address,
      title: `Asset ${assetId}`,
    },
  });
}

async function registerDocument(
  tx: Prisma.TransactionClient,
  assetDbId: string,
  event: EventContext,
  documentType: string,
) {
  const contentHash = stringArg(
    event.args,
    event.eventName === "AssetActivated" ? "acquisitionDocumentHash" : "documentHash",
  );
  const updated = await tx.assetDocument.updateMany({
    data: {
      registeredAt: event.blockTimestamp,
      sourceBlockNumber: event.blockNumber,
      sourceLogIndex: event.logIndex,
      sourceTxHash: event.transactionHash,
    },
    where: { assetDbId, contentHash, documentType },
  });
  if (updated.count === 0) {
    await tx.assetDocument.create({
      data: {
        assetDbId,
        contentHash,
        documentType,
        registeredAt: event.blockTimestamp,
        sourceBlockNumber: event.blockNumber,
        sourceLogIndex: event.logIndex,
        sourceTxHash: event.transactionHash,
      },
    });
  }
}

export function decodeDocumentType(value: string) {
  try {
    return hexToString(value as Hex, { size: 32 }).replace(/\0+$/u, "") || value;
  } catch {
    return value;
  }
}

function financialEventData(
  assetDbId: string,
  indexedEventId: string,
  event: EventContext,
  memberField: "contributor" | "member",
) {
  return {
    amount: bigintArg(event.args, "amount"),
    assetDbId,
    blockNumber: event.blockNumber,
    blockTimestamp: event.blockTimestamp,
    indexedEventId,
    logIndex: event.logIndex,
    memberAddress: getAddress(stringArg(event.args, memberField)),
    transactionHash: event.transactionHash,
  };
}

function bigintArg(args: Record<string, unknown>, key: string) {
  const value = args[key];
  if (typeof value !== "bigint") throw new Error(`Expected bigint event argument ${key}.`);
  return value;
}

function stringArg(args: Record<string, unknown>, key: string) {
  const value = args[key];
  if (typeof value !== "string") throw new Error(`Expected string event argument ${key}.`);
  return value;
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(
    JSON.stringify(value, (_key, item) => (typeof item === "bigint" ? item.toString() : item)),
  ) as Prisma.InputJsonValue;
}

function compareLogs(a: EventLog, b: EventLog) {
  const blockOrder = Number((a.blockNumber ?? 0n) - (b.blockNumber ?? 0n));
  return blockOrder || (a.logIndex ?? 0) - (b.logIndex ?? 0);
}

function minBigInt(a: bigint, b: bigint) {
  return a < b ? a : b;
}

function maxBigInt(a: bigint, b: bigint) {
  return a > b ? a : b;
}
