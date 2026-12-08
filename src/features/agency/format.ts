// Dates, durations and links, as the agency screens print them.
// Nothing here knows about a delivery: it only formats what it is given.
// Every function takes the locale of the screen last (French by default).

import { formatNumber } from "@/i18n/format";
import { DEFAULT_LOCALE, intlLocale } from "@/i18n/locales";
import { agencyText } from "./i18n";

export function parseDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  // A day without an hour ("2026-03-05") is that day here, not midnight in Greenwich.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`) : new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Formatters per locale and shape, built once: the screens print many dates.
const formatters = new Map<string, Intl.DateTimeFormat>();

function dateFormat(locale: string, shape: "time" | "day" | "dayYear" | "long" | "today"): Intl.DateTimeFormat {
  const key = `${locale}|${shape}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    const options: Record<typeof shape, Intl.DateTimeFormatOptions> = {
      time: { hour: "2-digit", minute: "2-digit" },
      day: { day: "numeric", month: "short" },
      dayYear: { day: "numeric", month: "short", year: "numeric" },
      long: { day: "numeric", month: "long", year: "numeric" },
      today: { weekday: "short", day: "numeric", month: "long", year: "numeric" },
    };
    formatter = new Intl.DateTimeFormat(intlLocale(locale), options[shape]);
    formatters.set(key, formatter);
  }
  return formatter;
}

/** "08:24", or a dash when the backend sent no usable date. */
export function formatTime(iso: string | null | undefined, locale: string = DEFAULT_LOCALE): string {
  const date = parseDate(iso);
  return date ? dateFormat(locale, "time").format(date) : "—";
}

/** "24 mars" (the year only when it is not the current one), or a dash. */
export function formatDay(iso: string | null | undefined, now: Date = new Date(), locale: string = DEFAULT_LOCALE): string {
  const date = parseDate(iso);
  if (!date) return "—";
  return dateFormat(locale, date.getFullYear() === now.getFullYear() ? "day" : "dayYear").format(date);
}

/** "24 mars, 10:30": a moment in a list or a timeline. */
export function formatDayTime(iso: string | null | undefined, now: Date = new Date(), locale: string = DEFAULT_LOCALE): string {
  const date = parseDate(iso);
  if (!date) return "—";
  return `${formatDay(iso, now, locale)}, ${dateFormat(locale, "time").format(date)}`;
}

/** "24 mars 2025 à 10:24": the date of a record, spelled out. */
export function formatLongDateTime(iso: string | null | undefined, locale: string = DEFAULT_LOCALE): string {
  const date = parseDate(iso);
  return date ? agencyText(locale)("format.dateAtTime", { date: dateFormat(locale, "long").format(date), time: dateFormat(locale, "time").format(date) }) : "—";
}

/** "12 janvier 2023". */
export function formatLongDate(iso: string | null | undefined, locale: string = DEFAULT_LOCALE): string {
  const date = parseDate(iso);
  return date ? dateFormat(locale, "long").format(date) : "—";
}

/** "Lun. 24 mars 2025": the day a board is about. */
export function formatToday(now: Date = new Date(), locale: string = DEFAULT_LOCALE): string {
  const text = dateFormat(locale, "today").format(now);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Il y a 5 min", "Il y a 2 h", "Il y a 3 j", then the date. Null without a usable date. */
export function relativeTime(iso: string | null | undefined, now: Date = new Date(), locale: string = DEFAULT_LOCALE): string | null {
  const date = parseDate(iso);
  if (!date) return null;
  const t = agencyText(locale);
  const minutes = Math.round((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return t("format.justNow");
  if (minutes < 60) return t("format.minutesAgo", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("format.hoursAgo", { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t("format.daysAgo", { count: days });
  return formatDay(iso, now, locale);
}

/** "28 min", "1 h 05". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes - hours * 60);
  return `${hours} h ${String(rest).padStart(2, "0")}`;
}

/** "Depuis 2 ans", "Depuis 5 mois": how long ago a date was, in the largest unit. */
export function since(iso: string | null | undefined, now: Date = new Date(), locale: string = DEFAULT_LOCALE): string | null {
  const date = parseDate(iso);
  if (!date) return null;
  const months = (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth() - (now.getDate() < date.getDate() ? 1 : 0);
  const t = agencyText(locale);
  if (months < 1) return t("format.sinceLessThanMonth");
  if (months < 12) return t("format.sinceMonths", { count: months });
  return t("format.sinceYears", { count: Math.floor(months / 12) });
}

export const formatCount = (value: number, locale: string = DEFAULT_LOCALE): string => formatNumber(value, { locale });

/** "97 %", "96,5 %" ("96.5%" in English). */
export const formatRate = (value: number, locale: string = DEFAULT_LOCALE): string =>
  agencyText(locale)("format.rate", { value: formatNumber(value, { locale }, { maximumFractionDigits: 1 }) });

/**
 * « Moussa K. »: the first name and the initial of the last, for a column
 * with no room for a whole name. A single name is left as it is.
 */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return name.trim();
  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}

// ── Links ───────────────────────────────────────────────────

const digits = (phone: string) => phone.replace(/[^\d+]/g, "");

export const telHref = (phone: string): string => `tel:${digits(phone)}`;

/** WhatsApp chat with this number; it wants the international form without the plus. */
export const whatsappHref = (phone: string): string => `https://wa.me/${digits(phone).replace(/^\+/, "")}`;

/** A map search for an address, in the map application of the device. */
export const mapsSearchHref = (query: string): string => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

/** A map opened on a point. */
export const mapsPointHref = (lat: number, lng: number): string => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
