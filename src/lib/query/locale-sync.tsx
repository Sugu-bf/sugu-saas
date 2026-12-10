"use client";

import { useEffect, useRef } from "react";
import { useLocale } from "next-intl";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";

// ============================================================
// Query keys do not carry the language: the API answers in the
// language of the NEXT_LOCALE cookie (relayed as Accept-Language).
// When the language changes (switcher, preferences, another tab of
// the account), what the cache holds was written in the former one:
// it is not shown again. Inactive answers are dropped; those on
// screen are fetched again and replaced when the new ones arrive.
// ============================================================

/** Forgets the answers of the former language and refetches those on screen. */
export function refetchInNewLanguage(client: QueryClient): Promise<void> {
  client.removeQueries({ type: "inactive" });
  return client.invalidateQueries({ type: "active" });
}

/** Watches the language of the page; mounted once, under the query and intl providers. */
export function LocaleQuerySync() {
  const locale = useLocale();
  const client = useQueryClient();
  const previous = useRef(locale);

  useEffect(() => {
    if (previous.current === locale) return;
    previous.current = locale;
    void refetchInNewLanguage(client);
  }, [client, locale]);

  return null;
}
