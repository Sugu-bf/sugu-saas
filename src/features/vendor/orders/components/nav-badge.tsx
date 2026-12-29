"use client";

import { useTranslations } from "next-intl";
import { useOrdersToHandle } from "../hooks";

/**
 * Orders that wait for the seller (to confirm or to prepare), beside
 * « Commandes » in the menu. The counts are those of the orders page: an
 * order handled there refreshes them.
 */
export function OrdersToHandleBadge() {
  const t = useTranslations("vendorOrders");
  const waiting = useOrdersToHandle();
  if (waiting <= 0) return null;

  return (
    <span className="ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-pill bg-primary px-1.5 text-meta font-semibold text-primary-foreground tabular-nums" data-orders-badge>
      <span aria-hidden="true">{waiting > 99 ? "99+" : waiting}</span>
      <span className="sr-only">{t("navBadge", { count: waiting })}</span>
    </span>
  );
}
