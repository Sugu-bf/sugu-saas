import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FinanceWithdraw } from "@/features/finance/components/withdraw";
import { FinanceLoading } from "@/features/finance/components/loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("meta.earningsWithdraw.title"), description: t("meta.earningsWithdraw.description") };
}

export default function DriverWithdrawPage() {
  // The screen reads its filters and its page from the address.
  return (
    <Suspense fallback={<FinanceLoading />}>
      <FinanceWithdraw profile="courier" />
    </Suspense>
  );
}
