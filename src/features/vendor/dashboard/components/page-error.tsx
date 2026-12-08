"use client";

import { useTranslations } from "next-intl";
import { ErrorState } from "@/components/feedback/error-state";

type ErrorPage = "dashboard" | "statistics" | "clients";

/**
 * Error boundary of a seller page, in the language of the screen: the
 * words of `createPageError`, read from `vendor.<page>.page.error`.
 */
export function vendorPageError(page: ErrorPage, logPrefix: string) {
  return function VendorPageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    const t = useTranslations("vendor");
    return (
      <div className="mx-auto flex max-w-7xl items-center justify-center py-24">
        <ErrorState title={t(`${page}.page.error.title`)} description={error.message || t(`${page}.page.error.description`)} onRetry={reset} error={error} logPrefix={logPrefix} />
      </div>
    );
  };
}
