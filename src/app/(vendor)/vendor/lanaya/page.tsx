import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SellerLanayaLoading, SellerLanayaScreen } from "@/features/lanaya/components/seller-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lanaya");
  return { title: t("meta.seller.title"), description: t("meta.seller.description") };
}

export default function Page() {
  // The invitation being answered comes from the address (?invitation=…).
  return (
    <Suspense fallback={<SellerLanayaLoading />}>
      <SellerLanayaScreen />
    </Suspense>
  );
}
