import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { describeFailureWith, type Failure, type FailureKind } from "@/lib/http/failure";
import type { OrdersT } from "./i18n";

// ============================================================
// What to tell the seller when an order request fails.
//
// The backend refuses a transition with 400 (wrong status), 422
// (business rule, e.g. unpaid COD Mixte fees), 403, 404 or 409, each
// with a sentence meant for the user. 5xx and network failures
// carry nothing usable: they get a neutral message, never the raw one.
// ============================================================

export type { Failure, FailureKind } from "@/lib/http/failure";

export type FailureWording = Partial<Record<FailureKind, string>>;

/** The neutral messages, worded for an order, in the language of `t`. */
export function orderFailureWording(t: OrdersT): FailureWording {
  return {
    not_found: t("errors.notFound"),
    conflict: t("errors.conflict"),
    refused: t("errors.refused"),
  };
}

export function describeFailure(error: unknown, wording: FailureWording = {}): Failure {
  return describeFailureWith(error, wording);
}

/** `describeFailure` with the order wording of the current language. */
export function useDescribeOrderFailure(): (error: unknown) => Failure {
  const t = useTranslations("vendorOrders");
  return useCallback((error: unknown) => describeFailure(error, orderFailureWording(t)), [t]);
}
