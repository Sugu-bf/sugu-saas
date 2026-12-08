"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatEquivalent } from "@/i18n/currency";
import { useDisplayCurrency } from "@/i18n/currency-provider";

/**
 * The amount of `<Money>` in the display currency of the account. When
 * another currency than FCFA is chosen, renders the converted amount
 * alone ("≈ 15,20 $") — never the FCFA amount next to it (product
 * decision 2026-12-08) — with "Montant indicatif, payé en FCFA" as a
 * tooltip and for screen readers. Renders `base` (the FCFA text) for XOF,
 * an unknown currency or a missing amount. Printed pages keep FCFA.
 */
export function MoneyEquivalent({
  francs,
  base,
  showPlus = false,
}: {
  francs: number | null | undefined;
  /** The FCFA text, shown when there is nothing to convert. */
  base: string;
  showPlus?: boolean;
}) {
  const { entry } = useDisplayCurrency();
  const locale = useLocale();
  const t = useTranslations("currency");
  const text = formatEquivalent(francs, entry, locale);
  if (!text) return <>{base}</>;
  const plus = showPlus && typeof francs === "number" && francs > 0 ? "+" : "";
  return (
    <>
      <span className="print:hidden" title={t("indicative")} data-money-equivalent="">
        {plus}
        {text}
        <span className="sr-only"> ({t("indicative")})</span>
      </span>
      <span className="hidden print:inline">{base}</span>
    </>
  );
}
