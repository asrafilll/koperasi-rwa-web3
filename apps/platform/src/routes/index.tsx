import { useTranslation } from "@repo/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { MarketingLayout } from "../modules/marketing/marketing-layout";
import { type DemoCampaign, demoCampaigns } from "../modules/marketing/demo-campaigns";

export const Route = createFileRoute("/")({
  component: LandingPage,
});

function LandingPage() {
  return (
    <MarketingLayout>
      <Hero />
      <Campaigns />
      <Participate />
    </MarketingLayout>
  );
}

function Hero() {
  const { t } = useTranslation();

  const stats = [
    { value: "412,750", label: t("landing.hero.stats.contributed") },
    { value: "7", label: t("landing.hero.stats.funded") },
    { value: "53", label: t("landing.hero.stats.members") },
  ];

  return (
    <header className="py-16 max-md:py-10">
      <div className="mx-auto grid max-w-6xl grid-cols-2 items-center gap-16 px-7 max-md:grid-cols-1 max-md:gap-9">
        <div>
          <h1 className="text-[clamp(2rem,3.6vw,2.9rem)] leading-[1.1] font-bold tracking-[-0.03em]">
            {t("landing.hero.title")}
          </h1>
          <p className="mt-4 max-w-[46ch] text-stone-500">{t("landing.hero.lede")}</p>
          <div className="mt-7 flex gap-3">
            <a
              href="#campaigns"
              className="rounded-full bg-[#1a6b52] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14573f]"
            >
              {t("landing.hero.browseCta")}
            </a>
            <a
              href="#participate"
              className="rounded-full border border-stone-200 px-6 py-2.5 text-sm font-semibold transition-colors hover:border-stone-500"
            >
              {t("landing.hero.howCta")}
            </a>
          </div>
          <div className="mt-10 flex gap-11 border-t border-stone-200 pt-6 max-md:gap-7">
            {stats.map((stat) => (
              <div key={stat.label}>
                <b className="block font-mono text-[1.4rem] font-semibold">{stat.value}</b>
                <small className="text-xs text-stone-500">{stat.label}</small>
              </div>
            ))}
          </div>
        </div>
        <div className="overflow-hidden rounded-xl shadow-[0_20px_48px_rgba(23,32,27,.14)]">
          <img
            src="https://picsum.photos/seed/kopasset-cooperative-workshop/1000/800"
            alt={t("landing.hero.imageAlt")}
            className="block aspect-[5/4] w-full object-cover"
          />
        </div>
      </div>
    </header>
  );
}

function Campaigns() {
  const { t } = useTranslation();

  return (
    <section id="campaigns" className="py-18 max-md:py-13">
      <div className="mx-auto max-w-6xl px-7">
        <div className="mb-8 flex items-baseline justify-between gap-6">
          <h2 className="text-[1.7rem] font-bold tracking-[-0.02em]">
            {t("landing.campaigns.title")}
          </h2>
        </div>
        <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-5 max-md:grid-cols-1">
          {demoCampaigns.map((campaign) => (
            <CampaignCard key={campaign.id} campaign={campaign} />
          ))}
        </div>
      </div>
    </section>
  );
}

const badgeStyles: Record<DemoCampaign["status"], string> = {
  funding: "bg-[#e3efe9] text-[#1a6b52]",
  active: "bg-[#e7f0e3] text-[#3f6a2e]",
  failed: "bg-red-50 text-[#b4483a]",
};

function CampaignCard({ campaign }: { campaign: DemoCampaign }) {
  const { t } = useTranslation();
  const failed = campaign.status === "failed";
  const percent = Math.round((campaign.contributed / campaign.target) * 1000) / 10;

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white transition-all hover:-translate-y-[3px] hover:shadow-[0_12px_32px_rgba(23,32,27,.1)]">
      <img
        src={`https://picsum.photos/seed/${campaign.imageSeed}/900/506`}
        alt={campaign.imageAlt}
        className="block aspect-video w-full object-cover"
      />
      <div className="flex flex-1 flex-col p-5 pb-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[1.05rem] font-semibold tracking-[-0.01em]">{campaign.title}</h3>
            <div className="mt-0.5 text-[.84rem] text-stone-500">{campaign.coop}</div>
          </div>
          <span
            className={`rounded-full px-3 py-0.5 text-xs font-semibold whitespace-nowrap ${badgeStyles[campaign.status]}`}
          >
            {t(`landing.campaigns.status.${campaign.status}`)}
          </span>
        </div>
        <div
          className={`mt-4 mb-2 h-[7px] overflow-hidden rounded-full ${failed ? "bg-red-50" : "bg-[#e3efe9]"}`}
        >
          <div
            className={`h-full rounded-full ${failed ? "bg-[#b4483a]" : "bg-[#1a6b52]"}`}
            style={{ width: `${percent}%` }}
          />
        </div>
        <div className="mt-auto flex justify-between text-[.8rem] text-stone-500">
          <span className="font-mono tabular-nums">{campaign.meta.left}</span>
          <span>{campaign.meta.right}</span>
        </div>
        {campaign.note ? (
          <div
            className={`mt-3.5 rounded-lg px-3 py-2 font-mono text-[.82rem] ${
              campaign.note.kind === "revenue"
                ? "bg-[#e3efe9] text-[#1a6b52]"
                : "bg-red-50 text-[#b4483a]"
            }`}
          >
            {campaign.note.text}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Participate() {
  const { t } = useTranslation();

  const steps = ["register", "faucet", "contribute", "claim"] as const;
  const markers = ["a", "b", "c", "d"];

  return (
    <section id="participate" className="border-y border-stone-200 bg-white py-18 max-md:py-13">
      <div className="mx-auto grid max-w-6xl grid-cols-[.8fr_1.2fr] gap-16 px-7 max-md:grid-cols-1 max-md:gap-9">
        <div>
          <h2 className="text-[1.7rem] font-bold tracking-[-0.02em]">
            {t("landing.participate.title")}
          </h2>
          <p className="mt-3 max-w-[40ch] text-stone-500">{t("landing.participate.lede")}</p>
        </div>
        <ol className="list-none">
          {steps.map((step, index) => (
            <li
              key={step}
              className="grid grid-cols-[44px_1fr] items-start gap-4 border-b border-stone-200 py-5 last:border-b-0"
            >
              <span className="grid size-10 place-items-center rounded-full bg-[#e3efe9] font-mono text-sm font-medium text-[#1a6b52]">
                {markers[index]}
              </span>
              <div>
                <b className="block font-semibold">
                  {t(`landing.participate.steps.${step}.title`)}
                </b>
                <span className="text-[.92rem] text-stone-500">
                  {t(`landing.participate.steps.${step}.body`)}
                </span>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
