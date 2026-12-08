import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SettingsPageLoading } from "@/features/settings/loading";
import { VendorSettingsScreen } from "@/features/vendor/settings/screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendor.settings.meta");
  return { title: t("title"), description: t("description") };
}

export default function VendorSettingsPage() {
  // The open section is read from the address (?section=…).
  return (
    <Suspense fallback={<SettingsPageLoading sections={11} />}>
      <VendorSettingsScreen />
    </Suspense>
  );
}
