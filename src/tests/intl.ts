/**
 * next-intl en test : les composants se rendent avec les vrais catalogues,
 * en français par défaut — les assertions existantes sur les textes français
 * restent valables. Un test peut basculer : `setTestLocale("en")`.
 */
import { createFormatter, createTranslator } from "next-intl";
import { DEFAULT_LOCALE, DEFAULT_TIME_ZONE, intlLocale, type Locale } from "@/i18n/locales";

type Catalog = Record<string, unknown>;

const files = import.meta.glob("../../messages/*/*.json", {
  eager: true,
  import: "default",
}) as Record<string, Catalog>;

const catalogs: Record<string, Catalog> = {};
for (const [file, content] of Object.entries(files)) {
  const match = /messages\/([^/]+)\/([^/]+)\.json$/.exec(file);
  if (!match) continue;
  const [, locale, namespace] = match;
  (catalogs[locale] ??= {})[namespace] = content;
}

let current: Locale = DEFAULT_LOCALE;

export function setTestLocale(locale: Locale): void {
  current = locale;
}

export function resetTestLocale(): void {
  current = DEFAULT_LOCALE;
}

export function getTestLocale(): Locale {
  return current;
}

export function testMessages(locale: Locale = current): Catalog {
  return catalogs[locale] ?? {};
}

export function testTranslator(namespace?: string, locale: Locale = current) {
  return createTranslator({
    locale,
    messages: testMessages(locale) as never,
    namespace: namespace as never,
    timeZone: DEFAULT_TIME_ZONE,
    onError: (error) => {
      throw error;
    },
  });
}

export function testFormatter(locale: Locale = current) {
  return createFormatter({ locale: intlLocale(locale) as Locale, timeZone: DEFAULT_TIME_ZONE });
}
