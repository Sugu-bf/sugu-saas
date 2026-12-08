import {
  DEFAULT_CURRENCY,
  DEFAULT_TIME_ZONE,
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  normalizeLocale,
  type Locale,
} from "./locales";

/** Fuseau horaire du compte (affichage des dates) — indépendant de la langue. */
export const TIME_ZONE_COOKIE = "sugu_tz";
/** Devise d'affichage du compte — indépendante de la langue. */
export const CURRENCY_COOKIE = "sugu_currency";
/** Un choix de langue fait déconnecté, à enregistrer sur le compte à la connexion. */
export const LOCALE_PENDING_COOKIE = "sugu_locale_pending";
/** Une devise choisie déconnecté, à enregistrer sur le compte à la connexion. */
export const CURRENCY_PENDING_COOKIE = "sugu_currency_pending";

export interface AccountLocalePreferences {
  locale: string;
  locale_chosen: boolean;
  currency: string;
  timezone: string;
}

export const PREFERENCE_COOKIE_OPTIONS = {
  path: "/",
  maxAge: LOCALE_COOKIE_MAX_AGE,
  sameSite: "lax" as const,
  // Lus par le navigateur (sélecteur) : pas httpOnly. Aucune donnée sensible.
  httpOnly: false,
};

export function readAccountPreferences(user: unknown): AccountLocalePreferences | null {
  const prefs = (user as { preferences_locale?: AccountLocalePreferences } | null)
    ?.preferences_locale;
  if (!prefs || typeof prefs.locale !== "string") return null;
  return {
    locale: normalizeLocale(prefs.locale) ?? prefs.locale,
    locale_chosen: Boolean(prefs.locale_chosen),
    currency: prefs.currency || DEFAULT_CURRENCY,
    timezone: prefs.timezone || DEFAULT_TIME_ZONE,
  };
}

export { LOCALE_COOKIE, normalizeLocale, type Locale };
