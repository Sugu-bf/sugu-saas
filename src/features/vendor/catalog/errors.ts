import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { describeFailureWith, type Failure, type FailureKind } from "@/lib/http/failure";
import type { CatalogT } from "./i18n";

// What to tell the seller when a catalogue request fails. Same rules as for
// orders (a 4xx sentence written for the user is shown, a 5xx or a network
// failure gets a neutral one); only the sentences naming the object differ.

export type { Failure };

export type FailureWording = Partial<Record<FailureKind, string>>;

/** The neutral messages, worded for a product, in the language of `t`. */
export function catalogFailureWording(t: CatalogT): FailureWording {
  return {
    not_found: t("errors.notFound"),
    conflict: t("errors.conflict"),
    refused: t("errors.refused"),
  };
}

export function describeFailure(error: unknown, wording: FailureWording = {}): Failure {
  return describeFailureWith(error, wording);
}

/** `describeFailure` with the product wording of the current language. */
export function useDescribeCatalogFailure(): (error: unknown) => Failure {
  const t = useTranslations("vendorCatalog");
  return useCallback((error: unknown) => describeFailure(error, catalogFailureWording(t)), [t]);
}
