import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SupportLoading, SupportScreen } from "@/features/vendor/support/components/screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendor.support.meta");
  return { title: t("title"), description: t("description") };
}

export default function VendorTicketsPage() {
  // The screen reads the open ticket and the form of a new one from the address.
  return (
    <Suspense fallback={<SupportLoading />}>
      <SupportScreen />
    </Suspense>
  );
}
