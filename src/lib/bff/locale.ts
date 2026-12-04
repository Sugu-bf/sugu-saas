import type { NextRequest, NextResponse } from "next/server";
import { apiBase } from "./upstream";
import { LOCALE_COOKIE, normalizeLocale, type Locale } from "@/i18n/locales";
import {
  CURRENCY_COOKIE,
  LOCALE_PENDING_COOKIE,
  PREFERENCE_COOKIE_OPTIONS,
  TIME_ZONE_COOKIE,
  readAccountPreferences,
} from "@/i18n/preferences";

/**
 * À l'ouverture d'une session : la langue, la devise et le fuseau du compte
 * reviennent sur ce navigateur — le choix survit à la déconnexion.
 *
 * Exception : une langue choisie juste avant de se connecter (sélecteur de
 * la page de connexion) est le choix le plus récent ; elle est enregistrée
 * sur le compte au lieu d'être écrasée.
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

  let locale: Locale | null = null;
  if (screenLocale && (pending || (prefs && !prefs.locale_chosen))) {
    locale = screenLocale;
    await saveAccountLocale(token, screenLocale, request.headers);
  } else if (prefs) {
    locale = normalizeLocale(prefs.locale);
  }

  if (locale) res.cookies.set(LOCALE_COOKIE, locale, PREFERENCE_COOKIE_OPTIONS);
  if (prefs?.timezone) res.cookies.set(TIME_ZONE_COOKIE, prefs.timezone, PREFERENCE_COOKIE_OPTIONS);
  if (prefs?.currency) res.cookies.set(CURRENCY_COOKIE, prefs.currency, PREFERENCE_COOKIE_OPTIONS);
  res.cookies.set(LOCALE_PENDING_COOKIE, "", { ...PREFERENCE_COOKIE_OPTIONS, maxAge: 0 });

  return locale;
}

/** Enregistre la langue sur le compte. Un échec ne bloque jamais la connexion. */
export async function saveAccountLocale(
  token: string,
  locale: Locale,
  incoming?: Headers,
): Promise<boolean> {
  try {
    const response = await fetch(`${apiBase()}/web-auth/preferences`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Locale": locale,
        Authorization: `Bearer ${token}`,
        ...(incoming?.get("x-forwarded-for")
          ? { "x-forwarded-for": incoming.get("x-forwarded-for") as string }
          : {}),
      },
      body: JSON.stringify({ locale }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
