import type { useTranslations } from "next-intl";

/** Translator of the `finance` namespace (from `useTranslations` or `getTranslations`). */
export type FinanceT = ReturnType<typeof useTranslations<"finance">>;
