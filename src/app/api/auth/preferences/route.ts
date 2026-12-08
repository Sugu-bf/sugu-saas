import { NextResponse, type NextRequest } from "next/server";
import { apiBase, clientAddressHeaders, localeFromHeaders } from "@/lib/bff/upstream";
import { checkSameOrigin, forbiddenOrigin } from "@/lib/bff/same-origin";
import { SESSION_COOKIE } from "@/lib/auth/session-user";
import { LOCALE_COOKIE, normalizeLocale } from "@/i18n/locales";
import { isCurrencyCode } from "@/i18n/currency";
import { fetchCurrencies } from "@/lib/bff/currencies";
import {
  CURRENCY_COOKIE,
  CURRENCY_PENDING_COOKIE,
  LOCALE_PENDING_COOKIE,
  PREFERENCE_COOKIE_OPTIONS,
  TIME_ZONE_COOKIE,
  readAccountPreferences,
} from "@/i18n/preferences";

// ============================================================
// PATCH /api/auth/preferences — langue, devise, fuseau horaire.
//
// Le sélecteur « Français / English » l'appelle avec { locale }, celui de
// la devise avec { currency } (une devise de GET /api/v1/currencies). Sans
// session, le choix reste sur ce navigateur (cookie) et sera enregistré sur
// le compte à la prochaine connexion ; avec session, il l'est tout de suite.
// ============================================================

export async function PATCH(request: NextRequest) {
  if (!checkSameOrigin(request.method, request.headers).ok) return forbiddenOrigin();

  let body: { locale?: unknown; currency?: unknown; timezone?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body." }, { status: 400 });
  }

  const locale = typeof body.locale === "string" ? normalizeLocale(body.locale) : null;
  if (body.locale !== undefined && !locale) {
    return NextResponse.json({ message: "Unsupported language." }, { status: 422 });
  }

  const currency = typeof body.currency === "string" ? body.currency.trim().toUpperCase() : null;
  if (body.currency !== undefined && !(await isOfferedCurrency(currency, locale ?? localeFromHeaders(request.headers)))) {
    return NextResponse.json({ message: "Unsupported currency." }, { status: 422 });
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value ?? null;
  const payload: Record<string, string> = {};
  if (locale) payload.locale = locale;
  if (currency) payload.currency = currency;
  if (typeof body.timezone === "string") payload.timezone = body.timezone;

  let saved = false;
  let message: string | undefined;
  let status = 200;
  let prefs = null;
  if (token) {
    try {
      const upstream = await fetch(`${apiBase()}/web-auth/preferences`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-Locale": locale ?? localeFromHeaders(request.headers),
          Authorization: `Bearer ${token}`,
          ...clientAddressHeaders(request.headers),
        },
        body: JSON.stringify(payload),
      });
      const json = await upstream.json().catch(() => ({}));
      saved = upstream.ok;
      message = json.message;
      if (!upstream.ok && upstream.status !== 401) {
        status = upstream.status;
        return NextResponse.json({ message, errors: json.errors }, { status });
      }
      prefs = readAccountPreferences({ preferences_locale: json.data });
    } catch {
      saved = false;
    }
  }

  const res = NextResponse.json({ data: { saved, preferences: prefs }, message }, { status });
  if (locale) res.cookies.set(LOCALE_COOKIE, locale, PREFERENCE_COOKIE_OPTIONS);
  if (prefs?.timezone) res.cookies.set(TIME_ZONE_COOKIE, prefs.timezone, PREFERENCE_COOKIE_OPTIONS);
  // The explicit choice of this request wins over what the account answered.
  const shownCurrency = currency ?? prefs?.currency;
  if (shownCurrency) res.cookies.set(CURRENCY_COOKIE, shownCurrency, PREFERENCE_COOKIE_OPTIONS);
  // Pas enregistré sur un compte : à faire à la prochaine connexion
  // (le dernier choix explicite gagne, pour la langue comme pour la devise).
  const pendingOptions = {
    ...PREFERENCE_COOKIE_OPTIONS,
    maxAge: saved ? 0 : PREFERENCE_COOKIE_OPTIONS.maxAge,
  };
  if (locale) res.cookies.set(LOCALE_PENDING_COOKIE, saved ? "" : "1", pendingOptions);
  if (currency) res.cookies.set(CURRENCY_PENDING_COOKIE, saved ? "" : "1", pendingOptions);
  res.headers.set("cache-control", "private, no-store");
  return res;
}

/**
 * Une devise de la liste proposée. Liste injoignable : tout code ISO à trois
 * lettres est accepté (le backend vérifie à nouveau quand une session existe,
 * et l'affichage retombe sur le FCFA pour une devise non proposée).
 */
async function isOfferedCurrency(code: string | null, locale: ReturnType<typeof localeFromHeaders>): Promise<boolean> {
  if (!isCurrencyCode(code)) return false;
  const offered = await fetchCurrencies(locale);
  return offered.length === 0 || offered.some((entry) => entry.code === code);
}
