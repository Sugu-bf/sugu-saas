import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DriverDashboardContent } from "./dashboard-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("meta.dashboard.title"), description: t("meta.dashboard.description") };
}

export default function DriverDashboardPage() {
  return <DriverDashboardContent />;
}
