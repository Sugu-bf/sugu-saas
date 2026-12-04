/**
 * Les langues de l'interface — seul endroit à modifier pour en ajouter une.
 *
 * Ajouter une langue (ex. « es ») :
 *   1. une entrée dans LOCALE_META ci-dessous ;
 *   2. un dossier messages/es/ (copie de messages/en/, puis traduction) ;
 *   3. la même langue dans config/locales.php du backend (e-mails, SMS, PDF).
 * Le test src/i18n/__tests__/catalog-parity.test.ts refuse une langue
 * incomplète (clé manquante, variable ICU différente).
 *
 * Langue, devise et fuseau horaire sont trois choix distincts : changer de
 * langue ne change ni la devise affichée (FCFA) ni l'heure.
 */
export const LOCALE_META = {
  fr: { label: "Français", short: "FR", intl: "fr-BF", ogLocale: "fr_BF", dir: "ltr" },
  en: { label: "English", short: "EN", intl: "en-GB", ogLocale: "en_GB", dir: "ltr" },
} as const;

export type Locale = keyof typeof LOCALE_META;

export const LOCALES = Object.keys(LOCALE_META) as Locale[];

export const DEFAULT_LOCALE: Locale = "fr";

/** Cookie du choix de langue (lu par le proxy et les appels API). */
export const LOCALE_COOKIE = "NEXT_LOCALE";

/** Un an : le choix survit à la déconnexion et au redémarrage. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const DEFAULT_CURRENCY = "XOF";
export const DEFAULT_TIME_ZONE = "Africa/Ouagadougou";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as string[]).includes(value);
}

/** « en-US », « EN » → « en » ; valeur inconnue → null. */
export function normalizeLocale(value: string | null | undefined): Locale | null {
  if (!value) return null;
  const lower = value.trim().toLowerCase();
  if (isLocale(lower)) return lower;
  const primary = lower.split(/[-_]/)[0];
  return isLocale(primary) ? primary : null;
}

/** Balise Intl d'une langue (formats de dates et de nombres). */
export function intlLocale(locale: string | null | undefined): string {
  return LOCALE_META[normalizeLocale(locale) ?? DEFAULT_LOCALE].intl;
}
