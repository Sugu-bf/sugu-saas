import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FinanceHistory } from "@/features/finance/components/history";
import { FinanceLoading } from "@/features/finance/components/loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.pages.earningsHistory");
  return { title: t("title"), description: t("description") };
}

export default function AgencyHistoryPage() {
  // The screen reads its filters and its page from the address.
  return (
    <Suspense fallback={<FinanceLoading />}>
      <FinanceHistory profile="agency" />
    </Suspense>
  );
}
