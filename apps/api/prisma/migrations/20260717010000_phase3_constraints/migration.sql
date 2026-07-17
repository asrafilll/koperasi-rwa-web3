ALTER TABLE "Member"
  ADD CONSTRAINT "Member_encryption_fields_complete"
  CHECK (
    ("encryptedMemberNumber" IS NULL AND "encryptionIv" IS NULL AND "encryptionAuthTag" IS NULL)
    OR
    ("encryptedMemberNumber" IS NOT NULL AND "encryptionIv" IS NOT NULL AND "encryptionAuthTag" IS NOT NULL)
  );

ALTER TABLE "Asset"
  ADD CONSTRAINT "Asset_amounts_nonnegative"
  CHECK (
    "targetAmount" > 0
    AND "totalContributed" >= 0
    AND "totalRevenueDeposited" >= 0
    AND "totalRevenueClaimed" >= 0
  );

ALTER TABLE "AssetDocument"
  ADD CONSTRAINT "AssetDocument_size_valid"
  CHECK ("sizeBytes" IS NULL OR ("sizeBytes" > 0 AND "sizeBytes" <= 10485760));

ALTER TABLE "RevenueReport"
  ADD CONSTRAINT "RevenueReport_values_valid"
  CHECK (
    "grossRevenue" >= 0
    AND "operatingCosts" >= 0
    AND "distributableRevenue" > 0
    AND "distributableRevenue" <= "grossRevenue"
    AND "periodStart" <= "periodEnd"
  );
