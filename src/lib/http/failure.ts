import { ApiError } from "./api-error";
import { mapSuguErrorMessage } from "./sugu-error-mapper";

// ============================================================
// What to tell the user when a request fails.
//
// The backend refuses an action with 400 (wrong state), 422
// (business rule or validation), 403, 404 or 409, each with a
// French sentence meant for the user. 5xx and network failures
// carry nothing usable: they get a neutral message, never the
// raw one.
//
// Each workspace words the neutral messages for what it shows
// (an order, a delivery) with `describeFailureWith`.
// ============================================================

export type FailureKind =
  | "network"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "validation"
  | "refused"
  | "throttled"
  | "server";

export interface Failure {
  kind: FailureKind;
  /** Safe to display. */
  message: string;
  /** Field errors of a 422, first message per field. */
  fields: Record<string, string>;
  /**
   * A change was sent and no answer came back (timeout, network, relay 502/504):
   * it may have been recorded. `message` then says so, never « not saved ».
   * Present (true) only then.
   */
  uncertain?: boolean;
}

/** Said when a change got no answer: it may have been recorded. Never invite a blind retry. */
export const UNCERTAIN_OUTCOME_MESSAGE = "La réponse du serveur tarde. L'opération a peut-être abouti : vérifiez avant de réessayer.";

/** True when a change failed without an answer saying what became of it (see `ApiError.isOutcomeUnknown`). */
export function isOutcomeUnknown(error: unknown): boolean {
  return error instanceof ApiError && error.isOutcomeUnknown;
}

const NEUTRAL: Record<FailureKind, string> = {
  network: "Connexion impossible. Vérifiez votre réseau puis réessayez.",
  unauthorized: "Votre session a expiré. Reconnectez-vous.",
  forbidden: "Vous n'avez pas le droit d'effectuer cette action.",
  not_found: "Cet élément est introuvable.",
  conflict: "Les données ont changé. Actualisez la page avant de réessayer.",
  validation: "Certaines informations sont incorrectes.",
  refused: "Cette action n'est pas possible pour le moment.",
  throttled: "Trop de demandes en peu de temps. Patientez une minute, puis réessayez.",
  server: "Le serveur a rencontré un problème. Réessayez dans un instant.",
};

function kindOf(status: number): FailureKind {
  if (status === 0) return "network";
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status === 422) return "validation";
  // The sentence of a rate limit is the framework's, in English: never shown.
  if (status === 429) return "throttled";
  if (status >= 500) return "server";
  return "refused";
}

/** Kinds whose backend sentence is written for the user and worth showing. */
const BACKEND_MESSAGE_KINDS: FailureKind[] = ["forbidden", "conflict", "validation", "refused"];

export function describeFailureWith(error: unknown, wording: Partial<Record<FailureKind, string>> = {}): Failure {
  const neutral = { ...NEUTRAL, ...wording };
  if (!(error instanceof ApiError)) {
    return { kind: "server", message: neutral.server, fields: {} };
  }

  const kind = kindOf(error.status);
  const fields: Record<string, string> = {};
  for (const [field, messages] of Object.entries(error.errors ?? {})) {
    if (messages[0]) fields[field] = messages[0];
  }

  const backendMessage = error.message && !/^HTTP \d+/.test(error.message) ? mapSuguErrorMessage(error) : null;
  if (error.isOutcomeUnknown) return { kind, message: UNCERTAIN_OUTCOME_MESSAGE, fields, uncertain: true };

  const message = BACKEND_MESSAGE_KINDS.includes(kind) && backendMessage ? backendMessage : neutral[kind];

  return { kind, message, fields };
}
