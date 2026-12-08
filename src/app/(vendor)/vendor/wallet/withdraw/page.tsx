import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FinanceWithdraw } from "@/features/finance/components/withdraw";
import { FinanceLoading } from "@/features/finance/components/loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("finance");
  return { title: t("meta.withdraw.title"), description: t("meta.withdraw.description") };
}

export default function VendorWithdrawPage() {
  // The screen reads its filters and its page from the address.
  return (
    <Suspense fallback={<FinanceLoading />}>
      <FinanceWithdraw profile="vendor" />
    </Suspense>
  );
}
