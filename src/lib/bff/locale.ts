import type { NextRequest, NextResponse } from "next/server";
import { apiBase } from "./upstream";
import { DEFAULT_LOCALE, LOCALE_COOKIE, normalizeLocale, type Locale } from "@/i18n/locales";
import { isCurrencyCode } from "@/i18n/currency";
import {
  CURRENCY_COOKIE,
  CURRENCY_PENDING_COOKIE,
  LOCALE_PENDING_COOKIE,
  PREFERENCE_COOKIE_OPTIONS,
  TIME_ZONE_COOKIE,
  readAccountPreferences,
} from "@/i18n/preferences";

/**
 * À l'ouverture d'une session : la langue, la devise et le fuseau du compte
 * reviennent sur ce navigateur — le choix survit à la déconnexion.
 *
 * Exception : une langue ou une devise choisie juste avant de se connecter
 * (sélecteur de la page de connexion, barre du haut déconnectée) est le
 * choix le plus récent ; elle est enregistrée sur le compte au lieu d'être
 * écrasée.
 */
export async function applyAccountPreferencesOnLogin(
  request: NextRequest,
  res: NextResponse,
  backendUser: unknown,
  token: string,
): Promise<Locale | null> {
  const prefs = readAccountPreferences(backendUser);
  const screenLocale = normalizeLocale(request.cookies.get(LOCALE_COOKIE)?.value);
  const pending = request.cookies.get(LOCALE_PENDING_COOKIE)?.value === "1";

  const browserCurrency = request.cookies.get(CURRENCY_COOKIE)?.value?.toUpperCase() ?? null;
  const currencyPending =
    request.cookies.get(CURRENCY_PENDING_COOKIE)?.value === "1" && isCurrencyCode(browserCurrency);

  const toSave: { locale?: Locale; currency?: string } = {};
  let locale: Locale | null = null;
  if (screenLocale && (pending || (prefs && !prefs.locale_chosen))) {
    locale = screenLocale;
    toSave.locale = screenLocale;
  } else if (prefs) {
    locale = normalizeLocale(prefs.locale);
  }

  let currency = prefs?.currency ?? null;
  if (currencyPending && browserCurrency && browserCurrency !== prefs?.currency) {
    currency = browserCurrency;
    toSave.currency = browserCurrency;
  }

  if (toSave.locale || toSave.currency) {
    await saveAccountPreferences(token, toSave, locale ?? screenLocale ?? undefined, request.headers);
  }

  if (locale) res.cookies.set(LOCALE_COOKIE, locale, PREFERENCE_COOKIE_OPTIONS);
  if (prefs?.timezone) res.cookies.set(TIME_ZONE_COOKIE, prefs.timezone, PREFERENCE_COOKIE_OPTIONS);
  if (currency) res.cookies.set(CURRENCY_COOKIE, currency, PREFERENCE_COOKIE_OPTIONS);
  res.cookies.set(LOCALE_PENDING_COOKIE, "", { ...PREFERENCE_COOKIE_OPTIONS, maxAge: 0 });
  res.cookies.set(CURRENCY_PENDING_COOKIE, "", { ...PREFERENCE_COOKIE_OPTIONS, maxAge: 0 });

  return locale;
}

/** Enregistre la langue sur le compte. Un échec ne bloque jamais la connexion. */
export async function saveAccountLocale(
  token: string,
  locale: Locale,
  incoming?: Headers,
): Promise<boolean> {
  return saveAccountPreferences(token, { locale }, locale, incoming);
}

/** Enregistre langue et/ou devise sur le compte. Un échec ne bloque jamais la connexion. */
export async function saveAccountPreferences(
  token: string,
  preferences: { locale?: Locale; currency?: string },
  locale?: Locale,
  incoming?: Headers,
): Promise<boolean> {
  try {
    const response = await fetch(`${apiBase()}/web-auth/preferences`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Locale": locale ?? preferences.locale ?? DEFAULT_LOCALE,
        Authorization: `Bearer ${token}`,
        ...(incoming?.get("x-forwarded-for")
          ? { "x-forwarded-for": incoming.get("x-forwarded-for") as string }
          : {}),
      },
      body: JSON.stringify(preferences),
    });
    return response.ok;
  } catch {
    return false;
  }
}
