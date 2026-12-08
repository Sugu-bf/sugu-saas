"use client";

import { useTranslations } from "next-intl";
import { ErrorState } from "@/components/feedback/error-state";

export default function CourierProfileError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("agency.courierProfile.pageError");
  return (
    <div className="mx-auto flex max-w-7xl items-center justify-center py-24">
      <ErrorState title={t("title")} description={error.message || t("description")} onRetry={reset} error={error} logPrefix="[Agency Coursier Detail]" />
    </div>
  );
}
