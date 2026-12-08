"use client";

import { useTranslations } from "next-intl";
import { ErrorState } from "@/components/feedback/error-state";

export default function DriverSettingsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("driver");
  return (
    <div className="mx-auto flex max-w-7xl items-center justify-center py-24">
      <ErrorState title={t("settings.loadError.title")} description={error.message || t("settings.loadError.description")} onRetry={reset} error={error} logPrefix="[Driver Paramètres]" />
    </div>
  );
}
