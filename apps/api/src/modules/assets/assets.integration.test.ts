import { afterEach, describe, expect, it } from "vitest";
import { app } from "../../app";
import { prisma } from "../../utils/prisma";

const integration = process.env.RUN_INTEGRATION === "true" ? describe : describe.skip;

integration("projected asset API", () => {
  afterEach(async () => {
    await prisma.assetDocument.deleteMany({ where: { contentHash: unpublishedDocumentHash } });
    await prisma.revenueReport.deleteMany({ where: { reportHash: unpublishedReportHash } });
  });

  it("returns seeded Anvil campaigns and direct chain state", async () => {
    const listResponse = await app.request("/assets");
    expect(listResponse.status).toBe(200);
    const body = (await listResponse.json()) as {
      assets: Array<{
        id: string;
        assetId: string;
        status: string;
        totalContributed: string;
        totalRevenueDeposited: string;
      }>;
    };

    expect(body.assets).toHaveLength(3);
    const funding = body.assets.find((asset) => asset.assetId === "0");
    expect(funding).toEqual(
      expect.objectContaining({ status: "Funding", totalContributed: "68500000000" }),
    );
    const active = body.assets.find((asset) => asset.assetId === "1");
    expect(active).toEqual(
      expect.objectContaining({ status: "Active", totalRevenueDeposited: "15000000000" }),
    );

    const detailResponse = await app.request(`/assets/${active?.id}`);
    expect(detailResponse.status).toBe(200);
    expect(await detailResponse.json()).toEqual(
      expect.objectContaining({ chainState: expect.anything() }),
    );

    const activityResponse = await app.request(`/assets/${funding?.id}/activity`);
    expect(activityResponse.status).toBe(200);
    const activity = (await activityResponse.json()) as {
      activity: Array<{ eventName: string }>;
    };
    expect(activity.activity.some((event) => event.eventName === "ContributionMade")).toBe(true);

    const firstPage = (await (
      await app.request(`/assets/${funding?.id}/activity?limit=1`)
    ).json()) as { activity: Array<{ id: string }>; nextCursor: string | null };
    expect(firstPage.activity).toHaveLength(1);
    expect(firstPage.nextCursor).toEqual(expect.any(String));
    const secondPage = (await (
      await app.request(
        `/assets/${funding?.id}/activity?limit=1&cursor=${encodeURIComponent(firstPage.nextCursor ?? "")}`,
      )
    ).json()) as { activity: Array<{ id: string }> };
    expect(secondPage.activity[0]?.id).not.toBe(firstPage.activity[0]?.id);

    if (!active) throw new Error("Expected the seeded active asset.");
    await prisma.assetDocument.create({
      data: {
        assetDbId: active.id,
        contentHash: unpublishedDocumentHash,
        documentType: "inspection",
      },
    });
    await prisma.revenueReport.create({
      data: {
        assetDbId: active.id,
        distributableRevenue: 1n,
        grossRevenue: 2n,
        operatingCosts: 1n,
        periodEnd: new Date("2026-06-30T00:00:00.000Z"),
        periodStart: new Date("2026-04-01T00:00:00.000Z"),
        reportHash: unpublishedReportHash,
      },
    });

    const documents = (await (await app.request(`/assets/${active.id}/documents`)).json()) as {
      documents: Array<{ contentHash: string }>;
    };
    expect(documents.documents).not.toContainEqual(
      expect.objectContaining({ contentHash: unpublishedDocumentHash }),
    );
    const distributions = (await (
      await app.request(`/assets/${active.id}/distributions`)
    ).json()) as { reports: Array<{ reportHash: string }> };
    expect(distributions.reports).not.toContainEqual(
      expect.objectContaining({ reportHash: unpublishedReportHash }),
    );
  });
});

const unpublishedDocumentHash = `0x${"ab".repeat(32)}`;
const unpublishedReportHash = `0x${"cd".repeat(32)}`;
