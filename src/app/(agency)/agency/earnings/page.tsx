import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FinanceOverview } from "@/features/finance/components/overview";
import { FinanceLoading } from "@/features/finance/components/loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.pages.earnings");
  return { title: t("title"), description: t("description") };
}

export default function AgencyOverviewPage() {
  // The screen reads its filters and its page from the address.
  return (
    <Suspense fallback={<FinanceLoading />}>
      <FinanceOverview profile="agency" />
    </Suspense>
  );
}
