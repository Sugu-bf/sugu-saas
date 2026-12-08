import type { DriverT } from "../i18n";
import { FAILURE_CODES, type FailureCode } from "./api";
import type { MissionAction, MissionScope } from "./contract";

// The words of the courier space: what a list is called, what a button says,
// why an action is held. One place (the `driver.missions` catalogue), so that
// a card, a page and a dialog never name the same thing twice.

/** The name of a list of missions. */
export const scopeLabel = (scope: MissionScope, t: DriverT): string => t(`missions.scope.${scope}`);

/** The button of each action, as the courier says it. */
export const actionLabel = (action: MissionAction, t: DriverT): string => t(`missions.action.${action}`);

/** Said once the server has accepted the action. */
export const actionDone = (action: MissionAction, t: DriverT): string => t(`missions.done.${action}`);

/** Why the next action is held, as `blocked_actions` codes it. */
const BLOCKED = ["COLLECTION_PENDING", "DELIVERY_FEE_UNPAID", "FEES_UNPAID", "ALREADY_COLLECTED"] as const;
type BlockedCode = (typeof BLOCKED)[number];

export function blockedReason(code: string | undefined, t: DriverT): string | null {
  if (!code) return null;
  return (BLOCKED as readonly string[]).includes(code) ? t(`missions.blocked.${code as BlockedCode}`) : t("missions.blocked.default");
}

/** The reason of a failure the courier can give. */
export const failureReason = (code: FailureCode, t: DriverT): string => t(`missions.failure.${code}`);

/** The reason of a failure, for a code this screen may not know. */
export function failureLabel(code: string | null, t: DriverT): string | null {
  if (!code || !(FAILURE_CODES as readonly string[]).includes(code)) return null;
  return failureReason(code as FailureCode, t);
}
