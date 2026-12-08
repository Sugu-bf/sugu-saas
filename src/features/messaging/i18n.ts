import { createTranslator } from "next-intl";
import { DEFAULT_LOCALE, normalizeLocale, type Locale } from "@/i18n/locales";
import fr from "../../../messages/fr/messaging.json";
import en from "../../../messages/en/messaging.json";

// Words of the messaging helpers that run outside a component (dates,
// previews, refusals): they take the locale of the screen as a parameter,
// French by default, and read the same catalog as the screens.

const CATALOGS: Record<Locale, typeof fr> = { fr, en: en as typeof fr };

const translators = new Map<Locale, ReturnType<typeof make>>();

function make(locale: Locale) {
  return createTranslator({ locale, messages: { messaging: CATALOGS[locale] }, namespace: "messaging" });
}

/** The translator of the messaging namespace in a locale (« fr » when unknown). */
export function messagingText(locale: string = DEFAULT_LOCALE) {
  const key = normalizeLocale(locale) ?? DEFAULT_LOCALE;
  let t = translators.get(key);
  if (!t) {
    t = make(key);
    translators.set(key, t);
  }
  return t;
}
