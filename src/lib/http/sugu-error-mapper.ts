/**
 * Maps backend errors to user-facing French messages.
 *
 * The Sugu backend prefixes business-rule errors in the `message` field as
 * `"SUGU-CODE: texte FR"` (HTTP 422 / 403) — see the backend source of truth
 * `docs/ERROR_CODES.md`. The technical prefix must NEVER reach the end user.
 *
 * Strategy:
 *  - Known SUGU codes → curated French message (single source for all dashboards).
 *  - Unknown SUGU codes → strip the prefix, show the backend French text.
 *  - No SUGU prefix → show the message as-is.
 *  - No usable message → generic fallback.
 *
 * Only the codes that actually reach sugu-saas endpoints are mapped here
 * (mark-delivered / shipment status / bulk-status, and the agency shipment
 * actions). The six confirm-stock codes are not reachable from these
 * dashboards. Add a code here the day a screen starts hitting an endpoint
 * that can emit it.
 *
 * The agency shipment endpoints answer some refusals with the BARE code as
 * their whole message (`"SUGU-AGENCY-NOT-ACCEPTED"`, no sentence): it is
 * mapped like a prefix, and never shown.
 */

/** Matches a leading `SUGU-XXX:` prefix, tolerant of optional whitespace after the colon. */
import frErrors from "../../../messages/fr/errors.json";
import { errorsTranslator } from "@/lib/i18n/runtime";

const SUGU_PREFIX_RE = /^(SUGU-[A-Z0-9-]+):\s*([\s\S]*)$/;

/** A message that is a code and nothing else. */
const SUGU_BARE_RE = /^SUGU-[A-Z0-9-]+$/;

/**
 * Curated messages for the SUGU codes reachable from sugu-saas, in French
 * (the reference). They live in the `errors` namespace (`errors.sugu.<code>`);
 * the functions below answer in the language of the page.
 */
export const SUGU_MESSAGES: Record<string, string> = frErrors.sugu;

function genericFallback(): string {
  return errorsTranslator()("generic");
}

/** The curated sentence of a known code, in the language of the page. */
function knownMessage(code: string): string | null {
  if (!Object.prototype.hasOwnProperty.call(SUGU_MESSAGES, code)) return null;
  return errorsTranslator()(`sugu.${code}` as "generic");
}

/** Extract a usable message string from any thrown value. */
function extractMessage(error: unknown): string | null {
  if (typeof error === "string") {
    return error.trim() || null;
  }
  if (error instanceof Error) {
    return error.message?.trim() || null;
  }
  if (error && typeof error === "object" && "message" in error) {
    const msg = (error as { message?: unknown }).message;
    return typeof msg === "string" ? msg.trim() || null : null;
  }
  return null;
}

/**
 * Turn any error into a clean French message safe to show to the user.
 *
 * @param error - an `ApiError`, a plain `Error`, a raw string, or anything.
 * @returns a user-facing FR message; never exposes a raw `SUGU-XXX:` prefix.
 */
export function mapSuguErrorMessage(error: unknown): string {
  const message = extractMessage(error);
  if (!message) return genericFallback();

  // The code alone: its sentence if it is known, never the code itself.
  if (SUGU_BARE_RE.test(message)) return knownMessage(message) ?? genericFallback();

  const match = SUGU_PREFIX_RE.exec(message);
  if (!match) {
    // No SUGU prefix → backend message is already user-facing.
    return message;
  }

  const [, code, rawText] = match;
  const known = knownMessage(code);
  if (known) return known;

  // Unknown SUGU code → never leak the prefix; fall back to the backend text.
  const text = rawText.trim();
  return text || genericFallback();
}

/**
 * Maps a BARE SUGU code to a curated French message.
 *
 * Distinct from `mapSuguErrorMessage`: the agency bulk-status endpoint is the
 * only place that exposes SUGU codes in a structured field
 * (`rejected[].reason`) — a plain code with no `": texte"` suffix. Feeding such
 * a code to `mapSuguErrorMessage` would leak it verbatim (the prefix regex
 * needs a colon), so this is the entry point for machine-readable codes.
 *
 * Unknown codes degrade to the generic fallback; the raw code is never shown.
 */
export function mapSuguCodeToMessage(code: string | null | undefined): string {
  if (!code) return genericFallback();
  return knownMessage(code.trim()) ?? genericFallback();
}
