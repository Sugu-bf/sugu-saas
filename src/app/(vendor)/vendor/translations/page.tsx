import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  TranslationOverviewLoading,
  TranslationOverviewScreen,
} from "@/features/vendor/translations/components/overview-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendorTranslations.meta");
  return { title: t("title"), description: t("description") };
}

export default function Page() {
  // The screen reads its filters from the address (useSearchParams).
  return (
    <Suspense fallback={<TranslationOverviewLoading />}>
      <TranslationOverviewScreen />
    </Suspense>
  );
}
