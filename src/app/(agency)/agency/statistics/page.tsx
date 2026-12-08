import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AgencyStatisticsScreen } from "@/features/agency/statistics/screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.pages.statistics");
  return { title: t("title"), description: t("description") };
}

export default function Page() {
  return <AgencyStatisticsScreen />;
}
