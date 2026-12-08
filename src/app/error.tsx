"use client";

import { useTranslations } from "next-intl";
import { ErrorState } from "@/components/feedback/error-state";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("shell.root.error");
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <ErrorState title={t("title")} description={error.message || t("description")} onRetry={reset} error={error} logPrefix="[Global]" />
    </div>
  );
}
