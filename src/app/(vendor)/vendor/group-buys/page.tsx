import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GroupBuysLoading, GroupBuysScreen } from "@/features/vendor/group-buys/components/screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendor.groupBuys.meta");
  return { title: t("title"), description: t("description") };
}

export default function Page() {
  // The screen reads its tab from the address.
  return (
    <Suspense fallback={<GroupBuysLoading />}>
      <GroupBuysScreen />
    </Suspense>
  );
}
