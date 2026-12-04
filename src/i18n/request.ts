import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { loadMessages } from "./messages";
import { DEFAULT_LOCALE, DEFAULT_TIME_ZONE, LOCALE_COOKIE, normalizeLocale } from "./locales";
import { TIME_ZONE_COOKIE } from "./preferences";

/**
 * Le portail partenaires n'a pas de préfixe de langue dans ses URL : la
 * langue vient du cookie NEXT_LOCALE (sélecteur, ou compte à la connexion).
 * Le fuseau horaire est un choix distinct (cookie sugu_tz, posé depuis le
 * compte) : changer de langue ne change pas l'heure affichée.
 */
export default getRequestConfig(async () => {
  const store = await cookies();
  const locale = normalizeLocale(store.get(LOCALE_COOKIE)?.value) ?? DEFAULT_LOCALE;
  const timeZone = validTimeZone(store.get(TIME_ZONE_COOKIE)?.value) ?? DEFAULT_TIME_ZONE;

  return {
    locale,
    messages: await loadMessages(locale),
    timeZone,
    onError(error) {
      if (process.env.NODE_ENV !== "production") console.error(error);
    },
    getMessageFallback({ namespace, key }) {
      return [namespace, key].filter(Boolean).join(".");
    },
  };
});

function validTimeZone(value: string | undefined): string | null {
  if (!value) return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value;
  } catch {
    return null;
  }
}
