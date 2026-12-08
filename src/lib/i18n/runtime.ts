import { createTranslator } from "next-intl";
import frErrors from "../../../messages/fr/errors.json";
import enErrors from "../../../messages/en/errors.json";
import frInsights from "../../../messages/fr/insights.json";
import enInsights from "../../../messages/en/insights.json";
import { DEFAULT_LOCALE, DEFAULT_TIME_ZONE, LOCALE_COOKIE, normalizeLocale, type Locale } from "@/i18n/locales";

// ============================================================
// Messages for code that runs outside React (HTTP error mapping,
// form failures computed in an event handler, formatting helpers).
// Components use `useTranslations`; these helpers read the language
// of the page (`<html lang>`, else the NEXT_LOCALE cookie) and fall
// back to French on the server, where a route passes its locale.
// Only small namespaces are bundled here: `errors` and `insights`.
// ============================================================

const CATALOGS = {
  errors: { fr: frErrors, en: enErrors as typeof frErrors },
  insights: { fr: frInsights, en: enInsights as typeof frInsights },
};

/** Language of the current page in the browser; French on the server. */
export function runtimeLocale(): Locale {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  const fromHtml = normalizeLocale(document.documentElement?.lang);
  if (fromHtml) return fromHtml;
  const cookie = document.cookie.split("; ").find((part) => part.startsWith(`${LOCALE_COOKIE}=`));
  return normalizeLocale(cookie?.slice(LOCALE_COOKIE.length + 1)) ?? DEFAULT_LOCALE;
}

function pick<N extends keyof typeof CATALOGS>(namespace: N, locale: string): { locale: Locale; messages: (typeof CATALOGS)[N]["fr"] } {
  const resolved = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  const catalogs = CATALOGS[namespace] as Partial<Record<Locale, (typeof CATALOGS)[N]["fr"]>>;
  return { locale: resolved, messages: catalogs[resolved] ?? CATALOGS[namespace].fr };
}

/** A translator of the `errors` namespace (a language without a catalogue reads French). */
export function errorsTranslator(locale: string = runtimeLocale()) {
  const { locale: resolved, messages } = pick("errors", locale);
  return createTranslator({ locale: resolved, messages: { errors: messages }, namespace: "errors", timeZone: DEFAULT_TIME_ZONE });
}

/** A translator of the `insights` namespace. */
export function insightsTranslator(locale: string = runtimeLocale()) {
  const { locale: resolved, messages } = pick("insights", locale);
  return createTranslator({ locale: resolved, messages: { insights: messages }, namespace: "insights", timeZone: DEFAULT_TIME_ZONE });
}
