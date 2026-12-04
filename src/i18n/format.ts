import { DEFAULT_CURRENCY, DEFAULT_TIME_ZONE, intlLocale } from "./locales";

/**
 * Formats de nombres, montants et dates — toujours dans la langue de
 * l'écran, jamais en « fr-FR » codé en dur.
 *
 * La devise est celle du MONTANT (les prix sont en FCFA) : elle ne dépend
 * pas de la langue. Un anglophone voit « F CFA 12,500 », un francophone
 * « 12 500 F CFA ».
 */

export interface FormatOptions {
  locale: string;
  currency?: string;
  timeZone?: string;
}

const numberFormatters = new Map<string, Intl.NumberFormat>();

function numberFormatter(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = numberFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(intlLocale(locale), options);
    numberFormatters.set(key, formatter);
  }
  return formatter;
}

export function formatNumber(
  value: number,
  { locale }: FormatOptions,
  options: Intl.NumberFormatOptions = {},
): string {
  return numberFormatter(locale, options).format(Number.isFinite(value) ? value : 0);
}

/** Un montant : « 12 500 F CFA » en français, « F CFA 12,500 » en anglais. */
export function formatMoney(
  amount: number,
  { locale, currency = DEFAULT_CURRENCY }: FormatOptions,
): string {
  const value = Number.isFinite(amount) ? amount : 0;
  const zeroDecimals = currency === "XOF" || currency === "XAF";
  return numberFormatter(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: zeroDecimals ? 0 : 2,
  }).format(value);
}

export function formatDate(
  value: Date | string | number | null | undefined,
  { locale, timeZone = DEFAULT_TIME_ZONE }: FormatOptions,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" },
): string {
  if (value === null || value === undefined || value === "") return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone, ...options }).format(date);
}

export function formatDateTime(
  value: Date | string | number | null | undefined,
  opts: FormatOptions,
): string {
  return formatDate(value, opts, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelative(
  value: Date | string | number,
  { locale }: FormatOptions,
  now: number = Date.now(),
): string {
  const date = value instanceof Date ? value : new Date(value);
  const seconds = Math.round((date.getTime() - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: "auto" });
  const abs = Math.abs(seconds);
  if (abs < 60) return rtf.format(seconds, "second");
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(seconds / 86400), "day");
  if (abs < 86400 * 365) return rtf.format(Math.round(seconds / (86400 * 30)), "month");
  return rtf.format(Math.round(seconds / (86400 * 365)), "year");
}
