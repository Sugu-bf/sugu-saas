import type { useTranslations } from "next-intl";

/** Translator of `vendor.groupBuys` (from `useTranslations` or `getTranslations`). */
export type GroupBuysT = ReturnType<typeof useTranslations<"vendor.groupBuys">>;

/** What the pieces of the page need to speak: the words, and the language numbers and dates are written in. */
export interface GroupBuysWords {
  t: GroupBuysT;
  locale: string;
  /** An amount the API returned in centimes, in the display currency of the account. */
  money: (cents: number) => string;
}
