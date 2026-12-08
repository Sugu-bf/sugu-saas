import { apiBase } from "./upstream";
import { parseCurrencies, type DisplayCurrency } from "@/i18n/currency";
import type { Locale } from "@/i18n/locales";

/** Les taux bougent une fois par jour : une heure de cache suffit. */
export const CURRENCIES_REVALIDATE_SECONDS = 3600;

/**
 * `GET /api/v1/currencies` — devises proposées, noms dans la langue de
 * l'écran (X-Locale). Server-only. Mis en cache 1 h par langue ; un échec
 * (réseau, délai, réponse illisible) donne une liste vide : l'écran reste
 * en FCFA seul, il ne casse jamais.
 */
export async function fetchCurrencies(locale: Locale): Promise<DisplayCurrency[]> {
  try {
    const response = await fetch(`${apiBase()}/currencies`, {
      headers: { Accept: "application/json", "X-Locale": locale },
      next: { revalidate: CURRENCIES_REVALIDATE_SECONDS, tags: ["currencies"] },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return [];
    return parseCurrencies(await response.json());
  } catch {
    return [];
  }
}
