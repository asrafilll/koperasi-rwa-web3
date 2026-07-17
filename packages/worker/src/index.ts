import { indexerConfig, redisConfig } from "@repo/config";
import { Queue, Worker, type ConnectionOptions, type Job } from "bullmq";
import { syncIndexer } from "./indexer";
import { logger } from "./logger";
import { prisma } from "./prisma";

export const connection: ConnectionOptions = {
  url: redisConfig.url,
  maxRetriesPerRequest: null,
};

export type IndexerJob = { requestedAt: string };
const queueName = "indexer";
let indexerQueue: Queue<IndexerJob> | null = null;

export function getIndexerQueue() {
  indexerQueue ??= new Queue<IndexerJob>(queueName, { connection });
  return indexerQueue;
}

export async function scheduleIndexer() {
  await getIndexerQueue().upsertJobScheduler(
    "indexer-sync",
    { every: indexerConfig.intervalMs },
    { data: { requestedAt: new Date().toISOString() }, name: "indexer:sync" },
  );
}

export async function processIndexerJob(job: Pick<Job<IndexerJob>, "id" | "name">) {
  try {
    const result = await syncIndexer();
    logger.info(
      {
        finalizedBlock: result.finalizedBlock.toString(),
        jobId: job.id,
        latestBlock: result.latestBlock.toString(),
      },
      "Indexer synchronization completed",
    );
    return {
      finalizedBlock: result.finalizedBlock.toString(),
      latestBlock: result.latestBlock.toString(),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown indexer error";
    await prisma.indexerState.updateMany({ data: { lastError: message, lastRunAt: new Date() } });
    throw error;
  }
}

export async function runWorker() {
  await scheduleIndexer();
  const worker = new Worker<IndexerJob>(queueName, processIndexerJob, {
    connection,
    concurrency: 1,
  });
  worker.on("completed", (job) => logger.info({ jobId: job.id }, "Indexer job completed"));
  worker.on("failed", (job, error) =>
    logger.error({ error, jobId: job?.id }, "Indexer job failed"),
  );
  return worker;
}

export { resetIndexer, syncIndexer } from "./indexer";
