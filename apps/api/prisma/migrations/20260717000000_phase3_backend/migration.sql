-- CreateEnum
CREATE TYPE "MemberStatus" AS ENUM ('Pending', 'Active', 'Suspended');

-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('Draft', 'Funding', 'Funded', 'Failed', 'Active', 'Closed');

-- CreateTable
CREATE TABLE "WalletAddress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "chainId" INTEGER NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalletAddress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Member" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "chainId" INTEGER NOT NULL,
    "registryAddress" TEXT NOT NULL,
    "walletAddress" TEXT NOT NULL,
    "memberIdHash" TEXT NOT NULL,
    "encryptedMemberNumber" TEXT,
    "encryptionIv" TEXT,
    "encryptionAuthTag" TEXT,
    "displayName" TEXT,
    "contactEmail" TEXT,
    "status" "MemberStatus" NOT NULL DEFAULT 'Pending',
    "registeredAt" TIMESTAMP(3),
    "sourceTxHash" TEXT,
    "sourceBlockNumber" BIGINT,
    "sourceLogIndex" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Asset" (
    "id" TEXT NOT NULL,
    "chainId" INTEGER NOT NULL,
    "poolAddress" TEXT NOT NULL,
    "assetId" BIGINT,
    "metadataUri" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "imageKey" TEXT,
    "offchainManaged" BOOLEAN NOT NULL DEFAULT true,
    "status" "AssetStatus" NOT NULL DEFAULT 'Draft',
    "targetAmount" BIGINT NOT NULL,
    "totalContributed" BIGINT NOT NULL DEFAULT 0,
    "totalRevenueDeposited" BIGINT NOT NULL DEFAULT 0,
    "totalRevenueClaimed" BIGINT NOT NULL DEFAULT 0,
    "fundingDeadline" TIMESTAMP(3) NOT NULL,
    "activatedAt" TIMESTAMP(3),
    "sourceTxHash" TEXT,
    "sourceBlockNumber" BIGINT,
    "sourceLogIndex" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssetDocument" (
    "id" TEXT NOT NULL,
    "assetDbId" TEXT NOT NULL,
    "uploaderUserId" TEXT,
    "documentType" TEXT NOT NULL,
    "originalName" TEXT,
    "contentType" TEXT,
    "sizeBytes" INTEGER,
    "storageKey" TEXT,
    "contentHash" TEXT NOT NULL,
    "registeredAt" TIMESTAMP(3),
    "sourceTxHash" TEXT,
    "sourceBlockNumber" BIGINT,
    "sourceLogIndex" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssetDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevenueReport" (
    "id" TEXT NOT NULL,
    "assetDbId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "grossRevenue" BIGINT NOT NULL,
    "operatingCosts" BIGINT NOT NULL,
    "distributableRevenue" BIGINT NOT NULL,
    "reportHash" TEXT NOT NULL,
    "notes" TEXT,
    "sourceTxHash" TEXT,
    "sourceBlockNumber" BIGINT,
    "sourceLogIndex" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RevenueReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contribution" (
    "id" TEXT NOT NULL,
    "assetDbId" TEXT NOT NULL,
    "memberAddress" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "transactionHash" TEXT NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "logIndex" INTEGER NOT NULL,
    "blockTimestamp" TIMESTAMP(3) NOT NULL,
    "indexedEventId" TEXT NOT NULL,

    CONSTRAINT "Contribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RevenueClaim" (
    "id" TEXT NOT NULL,
    "assetDbId" TEXT NOT NULL,
    "memberAddress" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "transactionHash" TEXT NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "logIndex" INTEGER NOT NULL,
    "blockTimestamp" TIMESTAMP(3) NOT NULL,
    "indexedEventId" TEXT NOT NULL,

    CONSTRAINT "RevenueClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Refund" (
    "id" TEXT NOT NULL,
    "assetDbId" TEXT NOT NULL,
    "memberAddress" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "transactionHash" TEXT NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "logIndex" INTEGER NOT NULL,
    "blockTimestamp" TIMESTAMP(3) NOT NULL,
    "indexedEventId" TEXT NOT NULL,

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IndexedEvent" (
    "id" TEXT NOT NULL,
    "chainId" INTEGER NOT NULL,
    "contractAddress" TEXT NOT NULL,
    "transactionHash" TEXT NOT NULL,
    "logIndex" INTEGER NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "blockHash" TEXT NOT NULL,
    "blockTimestamp" TIMESTAMP(3) NOT NULL,
    "eventName" TEXT NOT NULL,
    "args" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IndexedEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IndexerState" (
    "id" TEXT NOT NULL,
    "chainId" INTEGER NOT NULL,
    "contractAddress" TEXT NOT NULL,
    "lastProcessedBlock" BIGINT NOT NULL,
    "lastFinalizedBlock" BIGINT NOT NULL,
    "cursorBlockHash" TEXT NOT NULL,
    "lastRunAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastError" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IndexerState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WalletAddress_userId_idx" ON "WalletAddress"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "WalletAddress_address_chainId_key" ON "WalletAddress"("address", "chainId");

-- CreateIndex
CREATE INDEX "Member_userId_idx" ON "Member"("userId");

-- CreateIndex
CREATE INDEX "Member_memberIdHash_idx" ON "Member"("memberIdHash");

-- CreateIndex
CREATE UNIQUE INDEX "Member_chainId_registryAddress_walletAddress_key" ON "Member"("chainId", "registryAddress", "walletAddress");

-- CreateIndex
CREATE INDEX "Asset_chainId_poolAddress_status_idx" ON "Asset"("chainId", "poolAddress", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_chainId_poolAddress_assetId_key" ON "Asset"("chainId", "poolAddress", "assetId");

-- CreateIndex
CREATE INDEX "AssetDocument_assetDbId_createdAt_idx" ON "AssetDocument"("assetDbId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AssetDocument_assetDbId_contentHash_documentType_key" ON "AssetDocument"("assetDbId", "contentHash", "documentType");

-- CreateIndex
CREATE INDEX "RevenueReport_assetDbId_periodEnd_idx" ON "RevenueReport"("assetDbId", "periodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "RevenueReport_assetDbId_reportHash_key" ON "RevenueReport"("assetDbId", "reportHash");

-- CreateIndex
CREATE UNIQUE INDEX "Contribution_indexedEventId_key" ON "Contribution"("indexedEventId");

-- CreateIndex
CREATE INDEX "Contribution_memberAddress_blockNumber_idx" ON "Contribution"("memberAddress", "blockNumber");

-- CreateIndex
CREATE INDEX "Contribution_assetDbId_blockNumber_idx" ON "Contribution"("assetDbId", "blockNumber");

-- CreateIndex
CREATE UNIQUE INDEX "RevenueClaim_indexedEventId_key" ON "RevenueClaim"("indexedEventId");

-- CreateIndex
CREATE INDEX "RevenueClaim_memberAddress_blockNumber_idx" ON "RevenueClaim"("memberAddress", "blockNumber");

-- CreateIndex
CREATE INDEX "RevenueClaim_assetDbId_blockNumber_idx" ON "RevenueClaim"("assetDbId", "blockNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Refund_indexedEventId_key" ON "Refund"("indexedEventId");

-- CreateIndex
CREATE INDEX "Refund_memberAddress_blockNumber_idx" ON "Refund"("memberAddress", "blockNumber");

-- CreateIndex
CREATE INDEX "Refund_assetDbId_blockNumber_idx" ON "Refund"("assetDbId", "blockNumber");

-- CreateIndex
CREATE INDEX "IndexedEvent_chainId_contractAddress_blockNumber_logIndex_idx" ON "IndexedEvent"("chainId", "contractAddress", "blockNumber", "logIndex");

-- CreateIndex
CREATE UNIQUE INDEX "IndexedEvent_chainId_transactionHash_logIndex_key" ON "IndexedEvent"("chainId", "transactionHash", "logIndex");

-- CreateIndex
CREATE UNIQUE INDEX "IndexerState_chainId_contractAddress_key" ON "IndexerState"("chainId", "contractAddress");

-- AddForeignKey
ALTER TABLE "WalletAddress" ADD CONSTRAINT "WalletAddress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Member" ADD CONSTRAINT "Member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetDocument" ADD CONSTRAINT "AssetDocument_assetDbId_fkey" FOREIGN KEY ("assetDbId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetDocument" ADD CONSTRAINT "AssetDocument_uploaderUserId_fkey" FOREIGN KEY ("uploaderUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueReport" ADD CONSTRAINT "RevenueReport_assetDbId_fkey" FOREIGN KEY ("assetDbId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_assetDbId_fkey" FOREIGN KEY ("assetDbId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_indexedEventId_fkey" FOREIGN KEY ("indexedEventId") REFERENCES "IndexedEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueClaim" ADD CONSTRAINT "RevenueClaim_assetDbId_fkey" FOREIGN KEY ("assetDbId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueClaim" ADD CONSTRAINT "RevenueClaim_indexedEventId_fkey" FOREIGN KEY ("indexedEventId") REFERENCES "IndexedEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_assetDbId_fkey" FOREIGN KEY ("assetDbId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_indexedEventId_fkey" FOREIGN KEY ("indexedEventId") REFERENCES "IndexedEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
