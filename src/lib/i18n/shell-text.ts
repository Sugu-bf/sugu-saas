import { createTranslator } from "next-intl";
import { DEFAULT_LOCALE, DEFAULT_TIME_ZONE, normalizeLocale, type Locale } from "@/i18n/locales";
import fr from "../../../messages/fr/shell.json";
import en from "../../../messages/en/shell.json";

// Words of the shared helpers in `src/lib` that run outside a component
// (payment status labels, legacy date helpers). They take a locale,
// the language of the page by default, and read the `shell` catalog.

const CATALOGS: Record<Locale, typeof fr> = { fr, en: en as typeof fr };

const translators = new Map<Locale, ReturnType<typeof make>>();

function make(locale: Locale) {
  return createTranslator({ locale, messages: { shell: CATALOGS[locale] }, namespace: "shell.lib", timeZone: DEFAULT_TIME_ZONE });
}

/** The translator of `shell.lib` in a locale (« fr » when unknown). */
export function shellLibText(locale: string = DEFAULT_LOCALE) {
  const key = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  let t = translators.get(key);
  if (!t) {
    t = make(key);
    translators.set(key, t);
  }
  return t;
}
