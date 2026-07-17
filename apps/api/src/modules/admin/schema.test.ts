import { describe, expect, it } from "vitest";
import { createRevenueReportSchema } from "./schema";

describe("revenue report validation", () => {
  const report = {
    distributableRevenue: "60",
    grossRevenue: "100",
    operatingCosts: "40",
    periodEnd: "2026-06-30T00:00:00.000Z",
    periodStart: "2026-04-01T00:00:00.000Z",
  };

  it("accepts a balanced report", () => {
    expect(createRevenueReportSchema.safeParse(report).success).toBe(true);
  });

  it("rejects costs and distributions that exceed gross revenue", () => {
    expect(
      createRevenueReportSchema.safeParse({ ...report, distributableRevenue: "61" }).success,
    ).toBe(false);
  });
});
