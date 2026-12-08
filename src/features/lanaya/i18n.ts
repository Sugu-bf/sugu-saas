import { createTranslator, type useTranslations } from "next-intl";
import { DEFAULT_LOCALE, normalizeLocale, type Locale } from "@/i18n/locales";
import fr from "../../../messages/fr/lanaya.json";
import en from "../../../messages/en/lanaya.json";

// Words of the Lanaya helpers that run outside a component (dates, refusals,
// the invitation text): they take the locale of the screen as a parameter,
// French by default, and read the same catalog as the screens.

/** Translator of the `lanaya` namespace (from `useTranslations` or `getTranslations`). */
export type LanayaT = ReturnType<typeof useTranslations<"lanaya">>;

const CATALOGS: Record<Locale, typeof fr> = { fr, en: en as typeof fr };

const translators = new Map<Locale, ReturnType<typeof make>>();

function make(locale: Locale) {
  return createTranslator({ locale, messages: { lanaya: CATALOGS[locale] }, namespace: "lanaya" });
}

/** The translator of the lanaya namespace in a locale (« fr » when unknown). */
export function lanayaText(locale: string = DEFAULT_LOCALE) {
  const key = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  let t = translators.get(key);
  if (!t) {
    t = make(key);
    translators.set(key, t);
  }
  return t;
}
