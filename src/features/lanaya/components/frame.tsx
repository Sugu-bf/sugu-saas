"use client";

import { useMemo, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Card, Section, cn } from "@/design-system";
import { formatDate as formatLocalDate } from "@/i18n/format";
import { DEFAULT_LOCALE, intlLocale } from "@/i18n/locales";
import { lanayaText } from "../i18n";

// ============================================================
// Lanaya — page frame and small shared pieces.
// ============================================================

/** Root of a Lanabaga page: the `.sugu-ui` scope and the page width. */
export function LanayaPage({ children, className, ...props }: { children: ReactNode; className?: string; "aria-busy"?: boolean }) {
  return (
    <div className={cn("sugu-ui mx-auto flex w-full max-w-[96rem] flex-col gap-4", className)} {...props}>
      {children}
    </div>
  );
}

/** A titled block in its card, as every block of the mockups is. */
export function Panel({ className, ...props }: React.ComponentProps<typeof Section>) {
  return (
    <Card className={cn("min-w-0", className)}>
      <Section {...props} />
    </Card>
  );
}

/** "+22670123456" → "+226 70 12 34 56": the numbers of the pilot country, in pairs as people read them. */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return "—";
  const match = /^\+226(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(phone.replace(/\s/g, ""));
  return match ? `+226 ${match.slice(1).join(" ")}` : phone;
}

/** Key figures: two columns on a phone (never a row that scrolls sideways), then three or four. */
export function KpiRow({ children, columns = 4, label }: { children: ReactNode; columns?: 3 | 4; label: string }) {
  return (
    <section aria-label={label} className={cn("grid grid-cols-2 gap-2.5 md:gap-3", columns === 4 ? "xl:grid-cols-4" : "max-md:[&>*:last-child:nth-child(odd)]:col-span-2 md:grid-cols-3")}>
      {children}
    </section>
  );
}

const DATE: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };
const SHORT_DATE: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
const DATE_TIME: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" };

function dated(iso: string | null | undefined, locale: string, options: Intl.DateTimeFormatOptions): string {
  if (!iso) return "—";
  return formatLocalDate(iso, { locale }, options) || "—";
}

export function formatDate(iso: string | null | undefined, locale: string = DEFAULT_LOCALE): string {
  return dated(iso, locale, DATE);
}

/** "21 oct. 2026": for a column of a table. */
export function formatShortDate(iso: string | null | undefined, locale: string = DEFAULT_LOCALE): string {
  return dated(iso, locale, SHORT_DATE);
}

export function formatDateTime(iso: string | null | undefined, locale: string = DEFAULT_LOCALE): string {
  return dated(iso, locale, DATE_TIME);
}

/** "Aujourd'hui, 10:24", "Hier, 16:30", "Il y a 3 jours", or the date. */
export function formatRelative(iso: string | null | undefined, now: Date = new Date(), locale: string = DEFAULT_LOCALE): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const t = lanayaText(locale);
  const time = date.toLocaleTimeString(intlLocale(locale), { hour: "2-digit", minute: "2-digit" });
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days === 0) return t("format.today", { time });
  if (days === 1) return t("format.yesterday", { time });
  if (days > 1 && days < 7) return t("format.daysAgo", { count: days });
  if (days >= 7 && days < 14) return t("format.weekAgo");
  return formatDate(iso, locale);
}

/** The date helpers above, in the language of the screen. */
export function useLanayaDates() {
  const locale = useLocale();
  return useMemo(
    () => ({
      date: (iso: string | null | undefined) => formatDate(iso, locale),
      shortDate: (iso: string | null | undefined) => formatShortDate(iso, locale),
      dateTime: (iso: string | null | undefined) => formatDateTime(iso, locale),
      relative: (iso: string | null | undefined) => formatRelative(iso, new Date(), locale),
    }),
    [locale],
  );
}

/** Capacity as a ring: active sellers over the effective capacity, from the server. */
export function CapacityRing({ active, effective, className }: { active: number; effective: number; className?: string }) {
  const ratio = effective > 0 ? Math.min(1, active / effective) : 0;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className={cn("relative size-24 shrink-0", className)}>
      <svg viewBox="0 0 80 80" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="40" cy="40" r={radius} fill="none" strokeWidth="8" className="stroke-border" />
        {/* Nothing drawn for zero: a round cap of length 0 would still show a dot. */}
        {ratio > 0 && (
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            className="stroke-success-icon"
            strokeDasharray={`${circumference * ratio} ${circumference}`}
          />
        )}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-section-title font-semibold text-foreground tabular-nums">
        {active} / {effective}
      </span>
    </div>
  );
}

export const EXPERIENCE_BANDS = [
  { value: "<1", key: "lessThan1" },
  { value: "1-3", key: "oneToThree" },
  { value: "3-5", key: "threeToFive" },
  { value: "5-10", key: "fiveToTen" },
  { value: "10+", key: "moreThan10" },
] as const;

export const LEAD_SOURCES = [
  { value: "recommendation", key: "recommendation" },
  { value: "personal_network", key: "personalNetwork" },
  { value: "trade_fair", key: "tradeFair" },
  { value: "social_network", key: "socialNetwork" },
  { value: "website", key: "website" },
  { value: "other", key: "other" },
] as const;

export const REFERENCE_RELATIONS = [
  { value: "regular_client", key: "regularClient" },
  { value: "business_partner", key: "businessPartner" },
  { value: "supplier", key: "supplier" },
  { value: "former_employer", key: "formerEmployer" },
  { value: "other", key: "other" },
] as const;

/** The option lists above, labelled in the language of the screen. */
export function useLanayaOptions() {
  const t = useTranslations("lanaya.options");
  return useMemo(
    () => ({
      experience: EXPERIENCE_BANDS.map(({ value, key }) => ({ value, label: t(`experience.${key}`) })),
      sources: LEAD_SOURCES.map(({ value, key }) => ({ value, label: t(`sources.${key}`) })),
      relations: REFERENCE_RELATIONS.map(({ value, key }) => ({ value, label: t(`relations.${key}`) })),
    }),
    [t],
  );
}

/** Phone numbers are typed without their country code; the server adds it. */
export const PHONE_PREFIX = "+226";
