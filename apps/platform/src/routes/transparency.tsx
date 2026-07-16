import { useTranslation } from "@repo/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { chainId, contracts, explorerAddressUrl } from "../modules/marketing/chain";
import { MarketingLayout } from "../modules/marketing/marketing-layout";

export const Route = createFileRoute("/transparency")({
  component: TransparencyPage,
});

function TransparencyPage() {
  const { t } = useTranslation();

  return (
    <MarketingLayout>
      <section className="py-18 max-md:py-13">
        <div className="mx-auto max-w-6xl px-7">
          <h2 className="text-[1.7rem] font-bold tracking-[-0.02em]">{t("transparency.title")}</h2>
          <p className="mt-3 max-w-[62ch] text-stone-500">{t("transparency.lede")}</p>
          {chainId ? (
            <p className="mt-6 inline-block rounded-full border border-stone-200 bg-white px-4 py-1.5 font-mono text-xs text-stone-500">
              {t("transparency.chain", { chainId })}
            </p>
          ) : null}
          <div className="mt-10 grid grid-cols-3 gap-4 max-md:grid-cols-1">
            {contracts.map((contract) => (
              <ContractCard
                key={contract.key}
                name={contract.name}
                role={t(`transparency.roles.${contract.key}`)}
                address={contract.address}
              />
            ))}
          </div>
          <p className="mt-7 max-w-[62ch] text-sm text-stone-500">{t("transparency.verifyNote")}</p>
        </div>
      </section>
    </MarketingLayout>
  );
}

function ContractCard({
  name,
  role,
  address,
}: {
  name: string;
  role: string;
  address: string | undefined;
}) {
  const { t } = useTranslation();
  const href = address ? explorerAddressUrl(address) : undefined;

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-5 transition-colors hover:border-[#1a6b52]/40">
      <b className="block text-[.95rem] font-semibold">{name}</b>
      <div className="mt-1 mb-3.5 text-[.82rem] text-stone-500">{role}</div>
      {address ? (
        <code className="font-mono text-xs break-all text-[#1a6b52]">{address}</code>
      ) : (
        <code className="font-mono text-xs text-stone-400">{t("transparency.notDeployed")}</code>
      )}
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="mt-3 block text-[.82rem] text-stone-500 transition-colors hover:text-stone-900"
        >
          {t("transparency.viewSource")}
        </a>
      ) : null}
    </div>
  );
}
