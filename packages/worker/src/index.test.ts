import { describe, expect, it, vi } from "vitest";

vi.mock("./indexer", () => ({
  resetIndexer: vi.fn(),
  syncIndexer: vi.fn().mockResolvedValue({ finalizedBlock: 9n, latestBlock: 11n }),
}));

import { connection, processIndexerJob } from "./index";

describe("worker", () => {
  it("uses a Redis connection that is safe for BullMQ workers", () => {
    expect(connection).toEqual(expect.objectContaining({ maxRetriesPerRequest: null }));
  });

  it("returns JSON-safe block numbers to BullMQ", async () => {
    await expect(processIndexerJob({ id: "job-1", name: "indexer:sync" })).resolves.toEqual({
      finalizedBlock: "9",
      latestBlock: "11",
    });
  });
});
