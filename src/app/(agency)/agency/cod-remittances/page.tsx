import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AgencyCodRemittancesScreen } from "@/features/agency/cod-remittances/screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.pages.cod");
  return { title: t("title"), description: t("description") };
}

export default function AgencyCodRemittancesPage() {
  return <AgencyCodRemittancesScreen />;
}
