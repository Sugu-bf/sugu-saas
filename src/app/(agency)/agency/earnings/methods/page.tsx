import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FinanceMethods } from "@/features/finance/components/methods";
import { FinanceLoading } from "@/features/finance/components/loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.pages.earningsMethods");
  return { title: t("title"), description: t("description") };
}

export default function AgencyMethodsPage() {
  // The screen reads its filters and its page from the address.
  return (
    <Suspense fallback={<FinanceLoading />}>
      <FinanceMethods profile="agency" />
    </Suspense>
  );
}
