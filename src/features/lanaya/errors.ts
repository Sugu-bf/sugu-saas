import { ApiError } from "@/lib/http/api-error";
import { describeFailureWith, type Failure } from "@/lib/http/failure";
import { runtimeLocale } from "@/lib/i18n/runtime";
import { lanayaText } from "./i18n";

export type { Failure } from "@/lib/http/failure";

// What to tell a Lanabaga, a candidate or a seller when a Lanaya request
// fails. The backend writes its refusals for the user ("SUGU-LANAYA-…: …");
// the code prefix is removed by the mapper and never shown.

export function describeLanayaFailure(error: unknown, locale: string = runtimeLocale()): Failure {
  const t = lanayaText(locale);
  // The private disk of the documents is down: say that, not "the server".
  if (error instanceof ApiError && error.code === "SUGU-LANAYA-STORAGE-UNAVAILABLE") {
    return { kind: "server", message: t("errors.storageUnavailable"), fields: {} };
  }
  return describeFailureWith(error, {
    not_found: t("errors.notFound"),
    conflict: t("errors.conflict"),
    refused: t("errors.refused"),
    forbidden: t("errors.forbidden"),
  });
}
