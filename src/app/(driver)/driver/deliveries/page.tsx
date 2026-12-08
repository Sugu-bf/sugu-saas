import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import MissionsLoading from "./loading";
import { MissionsContent } from "./missions-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("meta.missions.title"), description: t("meta.missions.description") };
}

export default function DriverMissionsPage() {
  // The list reads its tab, search and page from the address.
  return (
    <Suspense fallback={<MissionsLoading />}>
      <MissionsContent />
    </Suspense>
  );
}
