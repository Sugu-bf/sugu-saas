import { getTranslations } from "next-intl/server";
import type { StatusTranslator } from "./registry";
import { normalizeLocale } from "@/i18n/locales";

/** Server-side counterpart of `useStatusTranslator` (not exported by the client barrel). */
export async function getStatusTranslator(locale?: string): Promise<StatusTranslator> {
  const known = normalizeLocale(locale);
  const t = known ? await getTranslations({ locale: known, namespace: "status" }) : await getTranslations("status");
  return t as unknown as StatusTranslator;
}
