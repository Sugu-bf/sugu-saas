import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InventoryContent } from "./inventory-content";
import VendorInventoryLoading from "./loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendorCatalog.inventory.meta");
  return { title: t("title"), description: t("description") };
}

export default function VendorInventoryPage() {
  return (
    // The list reads its state from the URL (useSearchParams).
    <Suspense fallback={<VendorInventoryLoading />}>
      <InventoryContent />
    </Suspense>
  );
}
