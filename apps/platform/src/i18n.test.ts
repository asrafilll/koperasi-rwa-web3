import { describe, expect, it } from "vitest";
import { i18n } from "./i18n";

describe("platform i18n", () => {
  it("loads base translations", () => {
    expect(i18n.t("nav.brand", { lng: "en" })).toBe("Platform");
    expect(i18n.t("nav.dashboard", { lng: "id" })).toBe("Dasbor");
  });

  it("loads marketing page translations", () => {
    expect(i18n.t("landing.hero.title", { lng: "en" })).toBe(
      "Fund what your cooperative uses every day.",
    );
    expect(i18n.t("landing.campaigns.status.funding", { lng: "en" })).toBe("Funding");
    expect(i18n.t("transparency.title", { lng: "en" })).toBe("Verify everything yourself.");
  });

  it("falls back to English for marketing keys without id translations", () => {
    expect(i18n.t("landing.hero.title", { lng: "id" })).toBe(
      "Fund what your cooperative uses every day.",
    );
  });
});
