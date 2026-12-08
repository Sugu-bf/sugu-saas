import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DashboardContent } from "./dashboard-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.pages.dashboard");
  return { title: t("title"), description: t("description") };
}

export default function AgencyDashboardPage() {
  return <DashboardContent />;
}
