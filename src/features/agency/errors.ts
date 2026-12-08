import { describeFailureWith, type Failure } from "@/lib/http/failure";
import { mapSuguCodeToMessage } from "@/lib/http/sugu-error-mapper";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { agencyText } from "./i18n";

export type { Failure } from "@/lib/http/failure";

// What to tell the agency when one of its requests fails. The sentences of
// the backend are shown when it wrote them for the user; a bare SUGU code is
// mapped to its sentence and never shown (see sugu-error-mapper).

export function describeAgencyFailure(error: unknown, locale: string = DEFAULT_LOCALE): Failure {
  const t = agencyText(locale);
  return describeFailureWith(error, {
    not_found: t("errors.notFound"),
    conflict: t("errors.conflict"),
    refused: t("errors.refused"),
    forbidden: t("errors.forbidden"),
  });
}

/** The sentence of a refusal listed by a bulk change: its `reason` is a code, not a text. */
export function describeRejection(reason: string): string {
  return mapSuguCodeToMessage(reason);
}
