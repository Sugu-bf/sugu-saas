import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SuguBoxReceptions } from "@/features/vendor/sugubox/components/receptions";
import { SuguBoxLoading } from "@/features/vendor/sugubox/components/loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendorSugubox.receptions.meta");
  return { title: t("title"), description: t("description") };
}

export default function Page() {
  // The screen reads its filters and its page from the address.
  return (
    <Suspense fallback={<SuguBoxLoading />}>
      <SuguBoxReceptions />
    </Suspense>
  );
}
