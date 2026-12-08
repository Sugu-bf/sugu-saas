"use client";

import { useTranslations } from "next-intl";
import { ErrorState } from "@/design-system";

export interface ShellPageErrorProps {
  /** `reset` from the Next error boundary: re-renders the page. */
  reset: () => void;
}

/**
 * What the shell shows when a page throws while rendering. The frame and
 * the navigation stay usable; the error itself is not displayed.
 */
export function ShellPageError({ reset }: ShellPageErrorProps) {
  const t = useTranslations("shell.pageError");
  return (
    <div className="sugu-ui rounded-panel border border-border bg-surface">
      <ErrorState
        title={t("title")}
        description={t("description")}
        onRetry={reset}
      />
    </div>
  );
}
