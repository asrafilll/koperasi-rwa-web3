ALTER TABLE "Session"
  ADD COLUMN "walletAddress" TEXT,
  ADD COLUMN "walletChainId" INTEGER;

ALTER TABLE "RevenueReport"
  DROP CONSTRAINT "RevenueReport_values_valid";

ALTER TABLE "RevenueReport"
  ADD CONSTRAINT "RevenueReport_values_valid"
  CHECK (
    "grossRevenue" >= 0
    AND "operatingCosts" >= 0
    AND "distributableRevenue" > 0
    AND "operatingCosts" + "distributableRevenue" <= "grossRevenue"
    AND "periodStart" <= "periodEnd"
  );
