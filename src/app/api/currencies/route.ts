import { NextResponse, type NextRequest } from "next/server";
import { localeFromHeaders } from "@/lib/bff/upstream";
import { CURRENCIES_REVALIDATE_SECONDS, fetchCurrencies } from "@/lib/bff/currencies";
import { BASE_CURRENCY } from "@/i18n/currency";

// ============================================================
// GET /api/currencies — devises d'affichage proposées (public).
//
// Relaie GET /api/v1/currencies dans la langue de l'écran (X-Locale) ;
// la réponse amont est gardée 1 h (fetchCurrencies). Le sélecteur de
// devise l'appelle quand la liste n'a pas été rendue par le serveur.
// ============================================================

export async function GET(request: NextRequest) {
  const locale = localeFromHeaders(request.headers);
  const currencies = await fetchCurrencies(locale);
  const ok = currencies.length > 0;

  const res = NextResponse.json(
    {
      success: ok,
      data: { base: BASE_CURRENCY, default: BASE_CURRENCY, currencies },
      ...(ok ? {} : { message: "Currencies unavailable." }),
    },
    { status: ok ? 200 : 503 },
  );
  // Les noms dépendent de la langue (cookie) : cache du navigateur seulement.
  res.headers.set(
    "cache-control",
    ok ? `private, max-age=${CURRENCIES_REVALIDATE_SECONDS}` : "private, no-store",
  );
  res.headers.set("vary", "Cookie");
  return res;
}
