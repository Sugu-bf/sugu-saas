import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DriversContent } from "./drivers-content";
import DriversLoading from "./loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.couriers.meta");
  return { title: t("title"), description: t("description") };
}

export default function AgencyDriversPage() {
  return (
    // The list reads its state from the URL (useSearchParams).
    <Suspense fallback={<DriversLoading />}>
      <DriversContent />
    </Suspense>
  );
}
