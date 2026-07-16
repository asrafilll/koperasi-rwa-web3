import { useTranslation } from "@repo/i18n";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { chainId, contracts, explorerAddressUrl, truncateAddress } from "./chain";

export function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="marketing min-h-screen bg-stone-50 text-stone-900">
      <TestnetBanner />
      <MarketingNav />
      {children}
      <MarketingFooter />
    </div>
  );
}

function TestnetBanner() {
  const { t } = useTranslation();

  return (
    <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-[.82rem] text-amber-800">
      <b className="font-semibold">{t("landing.banner.lead")}</b> {t("landing.banner.body")}
    </div>
  );
}

function MarketingNav() {
  const { t } = useTranslation();

  return (
    <nav className="sticky top-0 z-20 border-b border-stone-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-7">
        <Link to="/" className="flex items-center gap-2.5 text-[1.02rem] font-bold">
          <BrandMark />
          KopAsset
        </Link>
        <div className="hidden gap-6 text-[.92rem] md:flex">
          <a href="/#campaigns" className="text-stone-500 transition-colors hover:text-stone-900">
            {t("landing.nav.assets")}
          </a>
          <Link
            to="/transparency"
            className="text-stone-500 transition-colors hover:text-stone-900"
          >
            {t("landing.nav.transparency")}
          </Link>
        </div>
        <Link
          to="/login"
          className="rounded-full bg-[#1a6b52] px-5 py-2.5 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#14573f]"
        >
          {t("landing.nav.signIn")}
        </Link>
      </div>
    </nav>
  );
}

function MarketingFooter() {
  const { t } = useTranslation();
  const deployed = contracts.filter((contract) => contract.address);

  return (
    <footer className="py-14">
      <div className="mx-auto max-w-6xl px-7">
        <div className="mb-8 flex flex-wrap gap-3">
          {deployed.map((contract) => (
            <ContractChip
              key={contract.key}
              name={contract.name}
              address={contract.address as string}
            />
          ))}
          <Link
            to="/transparency"
            className="rounded-full border border-stone-200 bg-white px-4 py-1.5 font-mono text-xs text-stone-500 transition-colors hover:border-[#1a6b52] hover:text-stone-900"
          >
            {deployed.length > 0
              ? chainId
                ? t("landing.footer.chain", { chainId })
                : t("landing.nav.transparency")
              : t("landing.footer.pendingDeployment")}
          </Link>
        </div>
        <p className="max-w-[78ch] border-t border-stone-200 pt-6 text-sm text-stone-500">
          {t("landing.footer.disclaimer")}
        </p>
      </div>
    </footer>
  );
}

function ContractChip({ name, address }: { name: string; address: string }) {
  const href = explorerAddressUrl(address);
  const className =
    "rounded-full border border-stone-200 bg-white px-4 py-1.5 font-mono text-xs text-stone-500 transition-colors hover:border-[#1a6b52] hover:text-stone-900";
  const label = (
    <>
      <b className="mr-2 font-medium text-stone-900">{name}</b>
      {truncateAddress(address)}
    </>
  );

  return href ? (
    <a className={className} href={href} target="_blank" rel="noreferrer">
      {label}
    </a>
  ) : (
    <span className={className}>{label}</span>
  );
}

export function BrandMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 26 26" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="24" height="24" rx="7" stroke="#1a6b52" strokeWidth="2" />
      <path
        d="M8 18V8l6 5 4-3.4V18"
        stroke="#1a6b52"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
