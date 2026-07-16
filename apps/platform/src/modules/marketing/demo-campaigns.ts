// Static demo campaigns shown on the public landing page until the Phase 3
// indexer provides real read models. Mirrors the seed scenarios in the spec.
export type DemoCampaign = {
  id: string;
  title: string;
  coop: string;
  status: "funding" | "active" | "failed";
  imageSeed: string;
  imageAlt: string;
  contributed: number;
  target: number;
  meta: { left: string; right: string };
  note?: { kind: "revenue" | "refund"; text: string };
};

export const demoCampaigns: DemoCampaign[] = [
  {
    id: "coffee-roaster",
    title: "15kg coffee roaster",
    coop: "Cascade Roasters Co-op",
    status: "funding",
    imageSeed: "kopasset-coffee-machine",
    imageAlt: "Industrial coffee roasting machine",
    contributed: 68_500,
    target: 100_000,
    meta: { left: "68,500 / 100,000 mUSD", right: "12 days left" },
  },
  {
    id: "grain-mill",
    title: "Grain mill",
    coop: "Prairie Grain Growers Co-op",
    status: "active",
    imageSeed: "kopasset-rice-mill",
    imageAlt: "Grain milling equipment",
    contributed: 150_000,
    target: 150_000,
    meta: { left: "150,000 mUSD funded", right: "6 distributions" },
    note: { kind: "revenue", text: "14,820 mUSD distributed to date" },
  },
  {
    id: "cold-storage",
    title: "Harbor cold storage",
    coop: "Penobscot Fishing Co-op",
    status: "failed",
    imageSeed: "kopasset-cold-storage",
    imageAlt: "Cold storage facility",
    contributed: 62_400,
    target: 200_000,
    meta: { left: "62,400 / 200,000 mUSD", right: "deadline passed" },
    note: { kind: "refund", text: "Contributions are refundable to members" },
  },
];
