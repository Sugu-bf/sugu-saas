import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HistoryContent } from "./history-content";
import HistoryLoading from "./loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("meta.history.title"), description: t("meta.history.description") };
}

export default function DriverHistoryPage() {
  // The list reads its filters and its page from the address.
  return (
    <Suspense fallback={<HistoryLoading />}>
      <HistoryContent />
    </Suspense>
  );
}
