import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SettingsPageLoading } from "@/features/settings/loading";
import { AgencySettingsScreen } from "@/features/agency/settings/screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.pages.settings");
  return { title: t("title"), description: t("description") };
}

export default function AgencySettingsPage() {
  // The open section is read from the address (?section=…).
  return (
    <Suspense fallback={<SettingsPageLoading sections={8} />}>
      <AgencySettingsScreen />
    </Suspense>
  );
}
