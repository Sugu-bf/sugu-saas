import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SettingsPageLoading } from "@/features/settings/loading";
import { DriverSettingsScreen } from "@/features/driver/settings/screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("meta.settings.title"), description: t("meta.settings.description") };
}

export default function DriverSettingsPage() {
  // The open section is read from the address (?section=…).
  return (
    <Suspense fallback={<SettingsPageLoading sections={5} />}>
      <DriverSettingsScreen />
    </Suspense>
  );
}
