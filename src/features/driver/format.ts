import { formatDate, formatNumber } from "@/i18n/format";
import type { DriverT } from "./i18n";

// Hours, days, distances and durations of the courier screens, in the
// language of the screen. A missing or unreadable date prints a dash.

const usable = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`) : new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "08:24". */
export function formatTime(iso: string | null | undefined, locale: string): string {
  const date = usable(iso);
  return date ? formatDate(date, { locale }, { hour: "2-digit", minute: "2-digit" }) : "—";
}

/** "24 mars" / "24 Mar" (the year only when it is not the current one). */
export function formatDay(iso: string | null | undefined, locale: string, now: Date = new Date()): string {
  const date = usable(iso);
  if (!date) return "—";
  const sameYear = date.getFullYear() === now.getFullYear();
  return formatDate(date, { locale }, sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}

/** "24 mars, 10:30". */
export function formatDayTime(iso: string | null | undefined, locale: string, now: Date = new Date()): string {
  const date = usable(iso);
  if (!date) return "—";
  return `${formatDay(iso, locale, now)}, ${formatTime(iso, locale)}`;
}

/** "28 min", "1 h 05". */
export function formatDuration(minutes: number, t: DriverT): string {
  if (minutes < 60) return t("format.minutes", { minutes: Math.round(minutes) });
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes - hours * 60);
  return t("format.hours", { hours, minutes: String(rest).padStart(2, "0") });
}

/** "3,2 km". */
export function formatKm(distance: number, locale: string, t: DriverT): string {
  return t("format.km", { distance: formatNumber(distance, { locale }, { maximumFractionDigits: 1 }) });
}

/** "12 500", "1 240": a count. */
export function formatCount(value: number, locale: string): string {
  return formatNumber(value, { locale });
}
