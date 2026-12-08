import { useTranslations } from "next-intl";
import type { StatusTranslator } from "./registry";

/**
 * Translator for status labels in the current language:
 *
 *   const ts = useStatusTranslator();
 *   orderStatus.resolve(code, ts).label;
 *   orderStatus.options(ts);
 *
 * Server components: `getStatusTranslator()` from "./status-server".
 */
export function useStatusTranslator(): StatusTranslator {
  return useTranslations("status") as unknown as StatusTranslator;
}
