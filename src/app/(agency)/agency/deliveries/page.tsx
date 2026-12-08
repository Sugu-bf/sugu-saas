import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DeliveriesContent } from "./deliveries-content";
import DeliveriesLoading from "./loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.deliveries.meta");
  return { title: t("listTitle"), description: t("listDescription") };
}

export default function AgencyDeliveriesPage() {
  return (
    // The list reads its state from the URL (useSearchParams).
    <Suspense fallback={<DeliveriesLoading />}>
      <DeliveriesContent />
    </Suspense>
  );
}
