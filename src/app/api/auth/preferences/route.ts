import { NextResponse, type NextRequest } from "next/server";
import { apiBase, clientAddressHeaders, localeFromHeaders } from "@/lib/bff/upstream";
import { checkSameOrigin, forbiddenOrigin } from "@/lib/bff/same-origin";
import { SESSION_COOKIE } from "@/lib/auth/session-user";
import { LOCALE_COOKIE, normalizeLocale } from "@/i18n/locales";
import {
  CURRENCY_COOKIE,
  LOCALE_PENDING_COOKIE,
  PREFERENCE_COOKIE_OPTIONS,
  TIME_ZONE_COOKIE,
  readAccountPreferences,
} from "@/i18n/preferences";

// ============================================================
// PATCH /api/auth/preferences — langue, devise, fuseau horaire.
//
// Le sélecteur « Français / English » l'appelle avec { locale }. Sans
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

  const token = request.cookies.get(SESSION_COOKIE)?.value ?? null;
  const payload: Record<string, string> = {};
  if (locale) payload.locale = locale;
  if (typeof body.currency === "string") payload.currency = body.currency;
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
  if (prefs?.currency) res.cookies.set(CURRENCY_COOKIE, prefs.currency, PREFERENCE_COOKIE_OPTIONS);
  // Pas enregistré sur un compte : à faire à la prochaine connexion.
  res.cookies.set(LOCALE_PENDING_COOKIE, saved ? "" : "1", {
    ...PREFERENCE_COOKIE_OPTIONS,
    maxAge: saved ? 0 : PREFERENCE_COOKIE_OPTIONS.maxAge,
  });
  res.headers.set("cache-control", "private, no-store");
  return res;
}
