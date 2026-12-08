"use client";

import { useTranslations } from "next-intl";
import { ErrorState } from "@/components/feedback/error-state";

type ErrorPage = "dashboard" | "settings" | "statistics" | "cod";

/**
 * Error boundary of an agency page, in the language of the screen: the
 * words of `createPageError`, read from `agency.pages.<page>.error`.
 */
export function agencyPageError(page: ErrorPage, logPrefix: string) {
  return function AgencyPageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    const t = useTranslations("agency.pages");
    return (
      <div className="mx-auto flex max-w-7xl items-center justify-center py-24">
        <ErrorState title={t(`${page}.error.title`)} description={error.message || t(`${page}.error.description`)} onRetry={reset} error={error} logPrefix={logPrefix} />
      </div>
    );
  };
}
