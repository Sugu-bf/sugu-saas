import { useLocale } from "next-intl";
import { intlLocale } from "@/i18n/locales";
import { cn } from "../cn";
import { MoneyEquivalent } from "./money-equivalent";

/* ============================================================
   Money convention

   The backend stores amounts in centimes (`*_amount`, `*_cents`
   columns: 5 000 000 = 50 000 FCFA). API responses are NOT uniform:

   - seller orders, items, totals → whole francs
     (`SellerOrderService::centsToUnits` divides before responding);
   - COD Mixte fees → centimes (see `lib/utils/format-cents.ts`).

   So the unit is part of every call: there is no `formatMoney(n)`.
   Pick the function that names the unit the endpoint really returns.

   Display currency (docs/I18N.md, backend docs/CURRENCIES.md): FCFA
   is the money of account. When the account chose another currency,
   `<Money>` shows the indicative converted amount alone ("≈ 15,20 $"),
   without the FCFA amount next to it (printed: FCFA). Every amount shown
   follows it, wallet and earnings included (decision 2026-12-10). FCFA
   only (`equivalent={false}` or the plain helpers below): amounts typed
   in a form and their limits, cash counted in hand (COD), invoices and
   slips. Text: `useFormatFrancs` / `useFormatCents`; key figure split
   from its unit: `useMoneyParts`.
   ============================================================ */

declare const centsBrand: unique symbol;
declare const francsBrand: unique symbol;

/** Amount in centimes (minor unit). 100 centimes = 1 FCFA. */
export type MoneyCents = number & { readonly [centsBrand]: true };
/** Amount in whole francs CFA. */
export type MoneyFrancs = number & { readonly [francsBrand]: true };

/** Tag a raw number as centimes, at the boundary where the API schema is parsed. */
export const asCents = (value: number): MoneyCents => value as MoneyCents;
/** Tag a raw number as francs, at the boundary where the API schema is parsed. */
export const asFrancs = (value: number): MoneyFrancs => value as MoneyFrancs;

export const centsToFrancs = (value: MoneyCents): MoneyFrancs => (value / 100) as MoneyFrancs;
export const francsToCents = (value: MoneyFrancs): MoneyCents => Math.round(value * 100) as MoneyCents;

export interface MoneyFormatOptions {
  /** Currency label. `false` returns the bare number. Defaults to "FCFA". */
  currency?: "FCFA" | "XOF" | false;
  /** Shown for `null`, `undefined` and non-finite values. Defaults to "—". */
  fallback?: string;
  /** Prefix positive amounts with "+" (wallet movements). */
  showPlus?: boolean;
  /** Language of the screen (digit grouping). Defaults to French: "50 000"; English gives "50,000". */
  locale?: string;
}

const NBSP = " ";

const FORMATTERS = new Map<string, Intl.NumberFormat>();

function formatter(locale: string | undefined): Intl.NumberFormat {
  const tag = intlLocale(locale);
  let found = FORMATTERS.get(tag);
  if (!found) {
    found = new Intl.NumberFormat(tag, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    FORMATTERS.set(tag, found);
  }
  return found;
}

function format(francs: number | null | undefined, options: MoneyFormatOptions): string {
  const { currency = "FCFA", fallback = "—", showPlus = false, locale } = options;
  // Missing is not zero: an absent amount must never read as "0 FCFA".
  if (francs === null || francs === undefined || !Number.isFinite(francs)) return fallback;
  // Intl groups with a narrow no-break space; normalise to U+00A0 so the
  // output is stable across runtimes and never wraps.
  const digits = formatter(locale).format(Math.abs(francs)).replace(/[   ]/g, NBSP);
  const sign = francs < 0 ? "-" : showPlus && francs > 0 ? "+" : "";
  return `${sign}${digits}${currency ? `${NBSP}${currency}` : ""}`;
}

/** Format an amount the API returned in **centimes**. 5 000 000 → "50 000 FCFA". */
export function formatMoneyFromCents(cents: number | null | undefined, options: MoneyFormatOptions = {}): string {
  const francs = cents === null || cents === undefined ? cents : cents / 100;
  return format(francs, options);
}

/** Format an amount the API returned in **francs**. 50 000 → "50 000 FCFA". */
export function formatMoneyFromFrancs(francs: number | null | undefined, options: MoneyFormatOptions = {}): string {
  return format(francs, options);
}

type MoneyProps = MoneyFormatOptions & {
  className?: string;
  /**
   * Show the amount in the display currency of the account (FCFA when it
   * is FCFA). `false` on financial screens, which stay FCFA only.
   * Defaults to `true`.
   */
  equivalent?: boolean;
} & (
    | { cents: number | null | undefined; francs?: never }
    | { francs: number | null | undefined; cents?: never }
  );

/** Amount with tabular figures, never wrapped. Exactly one of `cents` / `francs`. */
export function Money({ className, equivalent = true, ...props }: MoneyProps) {
  const screenLocale = useLocale();
  const { cents, francs, ...rest } = props;
  const options = { locale: screenLocale, ...rest };
  const inCents = "cents" in props;
  const text = inCents ? formatMoneyFromCents(cents, options) : formatMoneyFromFrancs(francs, options);
  const amountFrancs = inCents ? (cents === null || cents === undefined ? cents : cents / 100) : francs;
  return (
    <span className={cn("whitespace-nowrap tabular-nums", className)}>
      {equivalent && rest.currency !== false ? (
        <MoneyEquivalent francs={amountFrancs} base={text} showPlus={rest.showPlus} />
      ) : (
        text
      )}
    </span>
  );
}
