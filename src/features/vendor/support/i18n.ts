import { createTranslator } from "next-intl";
import { DEFAULT_LOCALE, normalizeLocale, type Locale } from "@/i18n/locales";
import fr from "../../../../messages/fr/vendor.json";
import en from "../../../../messages/en/vendor.json";

// Words of the support helpers that run outside a component (labels of a
// category, checks of the form, fallbacks of a parsed answer): they take the
// locale of the screen as a parameter, French by default, and read the same
// catalog as the screens (`vendor.support`).

const CATALOGS: Record<Locale, typeof fr> = { fr, en: en as unknown as typeof fr };

const translators = new Map<Locale, ReturnType<typeof make>>();

function make(locale: Locale) {
  return createTranslator({ locale, messages: { vendor: CATALOGS[locale] }, namespace: "vendor.support" });
}

/** The translator of `vendor.support` in a locale (« fr » when unknown). */
export function supportText(locale: string = DEFAULT_LOCALE) {
  const key = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  let t = translators.get(key);
  if (!t) {
    t = make(key);
    translators.set(key, t);
  }
  return t;
}
