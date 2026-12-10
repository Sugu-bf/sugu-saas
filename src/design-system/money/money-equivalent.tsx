"use client";

import { useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatEquivalent } from "@/i18n/currency";
import { useDisplayCurrency } from "@/i18n/currency-provider";
import { formatMoneyFromFrancs } from "./money";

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

/**
 * Text form of `<Money>` for places that need a string (chart labels,
 * sentences, table cells built as text): the indicative amount in the
 * display currency of the account ("≈ 15,20 $"), or the FCFA text when
 * the account shows FCFA. Financial screens keep `formatMoneyFrom*`.
 */
export function useFormatFrancs(): (francs: number | null | undefined, options?: { showPlus?: boolean }) => string {
  const { entry } = useDisplayCurrency();
  const locale = useLocale();
  return useCallback(
    (francs, options = {}) => {
      const converted = formatEquivalent(francs, entry, locale);
      if (!converted) return formatMoneyFromFrancs(francs, { locale, showPlus: options.showPlus });
      const plus = options.showPlus && typeof francs === "number" && francs > 0 ? "+" : "";
      return `${plus}${converted}`;
    },
    [entry, locale],
  );
}

/**
 * A key figure split in two: the number, and its unit set apart ("50 000"
 * + "FCFA"). In another display currency the unit is part of the converted
 * text ("≈ 76,30 $") and `unit` is null.
 */
export function useMoneyParts(): (francs: number | null | undefined) => { value: string; unit: string | null } {
  const { entry } = useDisplayCurrency();
  const locale = useLocale();
  return useCallback(
    (francs) => {
      const converted = formatEquivalent(francs, entry, locale);
      if (converted) return { value: converted, unit: null };
      return { value: formatMoneyFromFrancs(francs, { locale, currency: false }), unit: "FCFA" };
    },
    [entry, locale],
  );
}

/** `useFormatFrancs` for an amount the API returned in **centimes**. */
export function useFormatCents(): (cents: number | null | undefined, options?: { showPlus?: boolean }) => string {
  const formatFrancs = useFormatFrancs();
  return useCallback(
    (cents, options) => formatFrancs(cents === null || cents === undefined ? cents : cents / 100, options),
    [formatFrancs],
  );
}
