"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Badge, asFrancs, formatMoneyFromFrancs, useFormatFrancs } from "@/design-system";
import { formatDate, formatNumber } from "@/i18n/format";
import { ApiError } from "@/lib/http/api-error";
import { describeFailureWith, type Failure } from "@/lib/http/failure";
import { TYPE_LABELS, type ValidationKey } from "../contract";

/** Translator of `vendor.marketing`. */
export type MarketingT = ReturnType<typeof useTranslations<"vendor.marketing">>;

// Pieces the Marketing screens share. They follow their mock-up
// (docs/captures/references/v7-clients-marketing-stats-planche-1.png).

export const MARKETING = "/vendor/marketing";

/** Frame of the Marketing page: the Foundation scope, and the width its tables need. */
export function MarketingPage({ children, ...props }: { children: ReactNode; "aria-busy"?: boolean }) {
  return (
    <div className="sugu-ui mx-auto flex w-full max-w-[96rem] flex-col gap-4" {...props}>
      {children}
    </div>
  );
}

/** FCFA, as typed in the forms (coupon, promotion): the amount entered is in FCFA. */
export const formatFrancs = (value: number) => formatMoneyFromFrancs(asFrancs(value));

const DAY_YEAR: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" };
const DAY_ONLY: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" };

/** The words and formats of the Marketing screens, in the current language. */
export function useMarketingWords() {
  const t = useTranslations("vendor.marketing");
  const locale = useLocale();

  const units = useCallback((value: number) => formatNumber(value, { locale }), [locale]);
  /** Amounts shown in the lists: the display currency of the account. */
  const money = useFormatFrancs();

  /** "01 oct. – 31 déc. 2026"; the year of the start is said when it differs. */
  const period = useCallback(
    (startsAt: string | null, endsAt: string | null): string => {
      const start = startsAt ? new Date(startsAt) : null;
      const end = endsAt ? new Date(endsAt) : null;
      const day = (date: Date, options: Intl.DateTimeFormatOptions) => formatDate(date, { locale }, options);
      if (start && end) return `${day(start, start.getFullYear() === end.getFullYear() ? DAY_ONLY : DAY_YEAR)} – ${day(end, DAY_YEAR)}`;
      if (start) return t("period.since", { date: day(start, DAY_YEAR) });
      if (end) return t("period.until", { date: day(end, DAY_YEAR) });
      return t("period.none");
    },
    [locale, t],
  );

  /** "-10 %" or "-5 000 FCFA", as the offer takes it off. */
  const reduction = useCallback(
    (type: string, value: number): string => {
      if (type === "percent_off") return t("percentOff", { value: units(value) });
      if (type === "amount_off") return `−${money(value)}`;
      return "—";
    },
    [t, units, money],
  );

  const typeLabel = useCallback((type: string) => (TYPE_LABELS[type] ? t(`types.${TYPE_LABELS[type]}`) : type), [t]);

  /** The problems a form found, as the sentences shown under its fields. */
  const problems = useCallback(
    <Field extends string>(found: Partial<Record<Field, ValidationKey>>): Partial<Record<Field, string>> => {
      const out: Partial<Record<Field, string>> = {};
      for (const [field, key] of Object.entries(found) as Array<[Field, ValidationKey | undefined]>) {
        if (key) out[field] = t(`validation.${key}`);
      }
      return out;
    },
    [t],
  );

  return useMemo(() => ({ t, locale, units, money, period, reduction, typeLabel, problems }), [t, locale, units, money, period, reduction, typeLabel, problems]);
}

export function TypeBadge({ type }: { type: string }) {
  const { typeLabel } = useMarketingWords();
  return <Badge tone={type === "free_shipping" ? "neutral" : "info"}>{typeLabel(type)}</Badge>;
}

/** What went wrong when the board could not be read. */
export function describeLoadFailure(error: unknown, t: MarketingT): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t("loadFailure.network");
    if (error.status === 429) return t("loadFailure.throttled");
  }
  return t("loadFailure.generic");
}

/** What to tell the seller when a change is refused: the server's own sentence when it wrote one for them. */
export function describeChangeFailure(error: unknown, t: MarketingT): Failure {
  return describeFailureWith(error, {
    not_found: t("changeFailure.notFound"),
    validation: t("changeFailure.validation"),
    forbidden: t("changeFailure.forbidden"),
  });
}
