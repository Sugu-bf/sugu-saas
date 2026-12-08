import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StatisticsLoading, StatisticsScreen } from "@/features/vendor/statistics/components/screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendor.statistics.page");
  return { title: t("title"), description: t("description") };
}

export default function Page() {
  // The screen reads its period from the address.
  return (
    <Suspense fallback={<StatisticsLoading />}>
      <StatisticsScreen />
    </Suspense>
  );
}
