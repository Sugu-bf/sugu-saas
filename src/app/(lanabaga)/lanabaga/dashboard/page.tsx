import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DashboardContent } from "./dashboard-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lanaya");
  return { title: t("meta.dashboard.title"), description: t("meta.dashboard.description") };
}

export default function LanabagaDashboardPage() {
  return <DashboardContent />;
}
