import type { useTranslations } from "next-intl";

/** Translator of the `vendorOrders` namespace (from `useTranslations` or `getTranslations`). */
export type OrdersT = ReturnType<typeof useTranslations<"vendorOrders">>;
