import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FinanceMethods } from "@/features/finance/components/methods";
import { FinanceLoading } from "@/features/finance/components/loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("meta.earningsMethods.title"), description: t("meta.earningsMethods.description") };
}

export default function DriverMethodsPage() {
  // The screen reads its filters and its page from the address.
  return (
    <Suspense fallback={<FinanceLoading />}>
      <FinanceMethods profile="courier" />
    </Suspense>
  );
}
