import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FinanceWithdraw } from "@/features/finance/components/withdraw";
import { FinanceLoading } from "@/features/finance/components/loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.pages.earningsWithdraw");
  return { title: t("title"), description: t("description") };
}

export default function AgencyWithdrawPage() {
  // The screen reads its filters and its page from the address.
  return (
    <Suspense fallback={<FinanceLoading />}>
      <FinanceWithdraw profile="agency" />
    </Suspense>
  );
}
