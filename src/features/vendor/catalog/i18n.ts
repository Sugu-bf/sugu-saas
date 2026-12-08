import type { useTranslations } from "next-intl";

/** Translator of the `vendorCatalog` namespace (from `useTranslations` or `getTranslations`). */
export type CatalogT = ReturnType<typeof useTranslations<"vendorCatalog">>;
