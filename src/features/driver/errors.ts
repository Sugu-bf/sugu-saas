import { ApiError } from "@/lib/http/api-error";
import { describeFailureWith, type Failure } from "@/lib/http/failure";
import type { DriverT } from "./i18n";

export type { Failure } from "@/lib/http/failure";

// What to tell the courier when one of their requests fails. The sentences
// of the backend are shown when it wrote them for the user.

export function describeDriverFailure(error: unknown, t: DriverT): Failure {
  return describeFailureWith(error, {
    not_found: t("errors.notFound"),
    conflict: t("errors.conflict"),
    refused: t("errors.refused"),
  });
}

/**
 * The server refused because the courier cannot work (`courier.operational`):
 * documents not approved yet, or account suspended. A business refusal, not
 * an expired session: the courier is shown their file, not the sign-in page.
 */
export function isNotOperational(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && (error.code === "COURIER_KYC_PENDING" || error.code === "COURIER_NOT_ACTIVE" || error.code === "COURIER_PROFILE_NOT_FOUND");
}
