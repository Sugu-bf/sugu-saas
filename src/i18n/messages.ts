import { frCatalog, NAMESPACES, type Messages } from "./catalog";
import { DEFAULT_LOCALE, type Locale } from "./locales";

type Json = { [key: string]: Json } | string;

/** Fusion profonde : les clés absentes d'une langue retombent sur le français. */
function withFallback(base: Json, override: Json | undefined): Json {
  if (override === undefined) return base;
  if (typeof base === "string" || typeof override === "string") return override;
  const out: { [key: string]: Json } = { ...base };
  for (const [key, value] of Object.entries(override)) {
    out[key] = key in base ? withFallback(base[key], value) : value;
  }
  return out;
}

const cache = new Map<Locale, Promise<Messages>>();

/** Tous les messages d'une langue (chargés une fois par processus). */
export function loadMessages(locale: Locale): Promise<Messages> {
  if (locale === DEFAULT_LOCALE) return Promise.resolve(frCatalog);
  let pending = cache.get(locale);
  if (!pending) {
    pending = Promise.all(
      NAMESPACES.map(async (ns) => {
        const mod = (await import(`../../messages/${locale}/${ns}.json`)) as { default: Json };
        return [ns, withFallback(frCatalog[ns] as Json, mod.default)] as const;
      }),
    ).then((entries) => Object.fromEntries(entries) as unknown as Messages);
    cache.set(locale, pending);
  }
  return pending;
}
