"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatEquivalent } from "@/i18n/currency";
import { useDisplayCurrency } from "@/i18n/currency-provider";

/**
 * The indicative equivalent appended by `<Money>` when the account shows
 * another currency than FCFA: " ≈ 15,20 $", muted, never printed. Renders
 * nothing for XOF, for an unknown currency or for a missing amount — the
 * DOM of `<Money>` is then exactly the FCFA amount.
 */
export function MoneyEquivalent({ francs }: { francs: number | null | undefined }) {
  const { entry } = useDisplayCurrency();
  const locale = useLocale();
  const t = useTranslations("currency");
  const text = formatEquivalent(francs, entry, locale);
  if (!text) return null;
  return (
    <span
      className="font-normal whitespace-normal text-[0.85em] text-foreground-muted print:hidden"
      title={t("indicative")}
      data-money-equivalent=""
    >
      {" "}
      <span className="whitespace-nowrap">{text}</span>
      <span className="sr-only"> ({t("indicative")})</span>
    </span>
  );
}
