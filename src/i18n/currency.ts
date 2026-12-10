import { DEFAULT_CURRENCY, intlLocale } from "./locales";

/**
 * Devise d'affichage — règles pures, communes au serveur et au navigateur.
 *
 * Le FCFA (XOF) reste la monnaie de compte et de paiement : la devise choisie
 * ne sert qu'à afficher un équivalent indicatif (« ≈ 15,20 $ »). Sur le
 * portail partenaires le FCFA est toujours affiché en premier, et les écrans
 * financiers (portefeuille, versements, remises COD, grand livre, factures)
 * restent en FCFA seul. Contrat de l'API : docs/CURRENCIES.md (backend).
 */

/** Une devise proposée par `GET /api/v1/currencies`. */
export interface DisplayCurrency {
  code: string;
  name: string;
  symbol: string;
  /** Décimales de l'équivalent affiché (0 pour le XOF, 2 pour l'euro). */
  decimals: number;
  /** Unités de cette devise pour 1 XOF : montant affiché = montant XOF × rate. */
  rate: number;
  /** Parité fixe (XOF, XAF, EUR) ou taux du jour. */
  fixed: boolean;
  updated_at: string | null;
}

/** La devise de compte : jamais d'équivalent pour elle. */
export const BASE_CURRENCY = DEFAULT_CURRENCY;

/**
 * Devises hors Afrique : listées après les devises africaines, derrière un
 * séparateur. L'ordre vient de l'API (priorité africaine).
 */
export const INTERNATIONAL_CURRENCIES: readonly string[] = [
  "EUR",
  "USD",
  "GBP",
  "CHF",
  "CAD",
  "CNY",
  "JPY",
];

const CODE = /^[A-Z]{3}$/;

export function isCurrencyCode(value: unknown): value is string {
  return typeof value === "string" && CODE.test(value);
}

function parseEntry(raw: unknown): DisplayCurrency | null {
  if (!raw || typeof raw !== "object") return null;
  const entry = raw as Record<string, unknown>;
  const code = typeof entry.code === "string" ? entry.code.toUpperCase() : null;
  const rate = typeof entry.rate === "string" ? Number(entry.rate) : entry.rate;
  const decimals = typeof entry.decimals === "string" ? Number(entry.decimals) : entry.decimals;
  if (!isCurrencyCode(code)) return null;
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) return null;
  const places =
    typeof decimals === "number" && Number.isInteger(decimals) && decimals >= 0 && decimals <= 4
      ? decimals
      : 2;
  return {
    code,
    name: typeof entry.name === "string" && entry.name ? entry.name : code,
    symbol: typeof entry.symbol === "string" && entry.symbol ? entry.symbol : code,
    decimals: places,
    rate,
    fixed: Boolean(entry.fixed),
    updated_at: typeof entry.updated_at === "string" ? entry.updated_at : null,
  };
}

/**
 * La liste de `GET /api/v1/currencies` (ou de la route BFF), validée : une
 * entrée sans taux utilisable est écartée — on n'affiche jamais un montant faux.
 * Réponse illisible → liste vide.
 */
export function parseCurrencies(json: unknown): DisplayCurrency[] {
  const data = (json as { data?: { currencies?: unknown } } | null)?.data;
  const list = Array.isArray(data?.currencies) ? data.currencies : [];
  const seen = new Set<string>();
  const out: DisplayCurrency[] = [];
  for (const raw of list) {
    const entry = parseEntry(raw);
    if (!entry || seen.has(entry.code)) continue;
    seen.add(entry.code);
    out.push(entry);
  }
  return out;
}

/**
 * La devise affichée : le choix (cookie `sugu_currency`) s'il est proposé,
 * sinon le XOF. Liste inconnue (pas encore chargée) : XOF aussi.
 */
export function resolveCurrency(
  code: string | null | undefined,
  currencies: readonly DisplayCurrency[],
): DisplayCurrency | null {
  if (!code) return null;
  return currencies.find((entry) => entry.code === code.toUpperCase()) ?? null;
}

/** Devises africaines d'abord (ordre de l'API), puis les internationales. */
export function splitCurrencies(currencies: readonly DisplayCurrency[]): {
  african: DisplayCurrency[];
  international: DisplayCurrency[];
} {
  const african: DisplayCurrency[] = [];
  const international: DisplayCurrency[] = [];
  for (const entry of currencies) {
    (INTERNATIONAL_CURRENCIES.includes(entry.code) ? international : african).push(entry);
  }
  return { african, international };
}

/**
 * Montant en FCFA → montant dans la devise, arrondi à ses décimales
 * (au plus proche, la moitié s'éloignant de zéro).
 */
export function convertFromXof(
  francs: number,
  currency: Pick<DisplayCurrency, "rate" | "decimals">,
): number {
  if (!Number.isFinite(francs)) return 0;
  const factor = 10 ** currency.decimals;
  const raw = Math.abs(francs) * currency.rate * factor;
  // Corrige les erreurs binaires (1,005 × 100 = 100,49999…) avant d'arrondir.
  const rounded = Math.round(Number(raw.toPrecision(12))) / factor;
  return francs < 0 && rounded !== 0 ? -rounded : rounded;
}

const NBSP = "\u00a0";
const formatters = new Map<string, Intl.NumberFormat | null>();

function currencyFormatter(locale: string, currency: DisplayCurrency): Intl.NumberFormat | null {
  const tag = intlLocale(locale);
  const key = `${tag}|${currency.code}|${currency.decimals}`;
  if (!formatters.has(key)) {
    let formatter: Intl.NumberFormat | null = null;
    try {
      formatter = new Intl.NumberFormat(tag, {
        style: "currency",
        currency: currency.code,
        currencyDisplay: "narrowSymbol",
        minimumFractionDigits: currency.decimals,
        maximumFractionDigits: currency.decimals,
      });
    } catch {
      formatter = null;
    }
    formatters.set(key, formatter);
  }
  return formatters.get(key) ?? null;
}

/**
 * Un montant déjà converti, dans la langue de l'écran : « 15,20 $ » en
 * français, « $15.20 » en anglais. Espaces insécables : ne se coupe jamais.
 */
export function formatInCurrency(
  amount: number,
  currency: DisplayCurrency,
  locale: string,
): string {
  const formatter = currencyFormatter(locale, currency);
  const text = formatter
    ? formatter.format(amount)
    : `${new Intl.NumberFormat(intlLocale(locale), {
        minimumFractionDigits: currency.decimals,
        maximumFractionDigits: currency.decimals,
      }).format(amount)} ${currency.symbol}`;
  return text.replace(/\s/g, NBSP);
}

/**
 * L'équivalent indicatif d'un montant en FCFA (« ≈ 15,20 $ »), ou `null`
 * quand il n'y a rien à ajouter : devise XOF, devise inconnue, montant absent.
 */
export function formatEquivalent(
  francs: number | null | undefined,
  currency: DisplayCurrency | null,
  locale: string,
): string | null {
  if (!currency || currency.code === BASE_CURRENCY) return null;
  if (francs === null || francs === undefined || !Number.isFinite(francs)) return null;
  // No « ≈ » (decision 2026-12-10): the terms of sale say a converted
  // amount is approximate and the real price is the FCFA one.
  return formatInCurrency(convertFromXof(francs, currency), currency, locale);
}
