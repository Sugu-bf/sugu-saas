import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FinanceWithdrawals } from "@/features/finance/components/withdrawals";
import { FinanceLoading } from "@/features/finance/components/loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.pages.earningsWithdrawals");
  return { title: t("title"), description: t("description") };
}

export default function AgencyWithdrawalsPage() {
  // The screen reads its filters and its page from the address.
  return (
    <Suspense fallback={<FinanceLoading />}>
      <FinanceWithdrawals profile="agency" />
    </Suspense>
  );
}
