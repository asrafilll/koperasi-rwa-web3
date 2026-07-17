import { afterAll, describe, expect, it } from "vitest";
import { resetIndexer, syncIndexer } from "./indexer";
import { prisma } from "./prisma";

const integration = process.env.RUN_INTEGRATION === "true" ? describe : describe.skip;

integration("Anvil indexer", () => {
  afterAll(async () => prisma.$disconnect());

  it("projects seeded events and remains idempotent after restart", async () => {
    await resetIndexer();
    await syncIndexer();
    const first = await counts();

    expect(first.events).toBeGreaterThan(0);
    expect(first.assets).toBe(3);
    expect(first.members).toBe(4);
    expect(first.contributions).toBe(6);
    await expect(
      prisma.assetDocument.findFirst({
        select: { documentType: true, sourceTxHash: true },
        where: { documentType: "inspection" },
      }),
    ).resolves.toEqual({ documentType: "inspection", sourceTxHash: expect.any(String) });

    await syncIndexer();
    expect(await counts()).toEqual(first);
  }, 30_000);
});

async function counts() {
  const [events, assets, members, contributions] = await Promise.all([
    prisma.indexedEvent.count(),
    prisma.asset.count(),
    prisma.member.count(),
    prisma.contribution.count(),
  ]);
  return { assets, contributions, events, members };
}
