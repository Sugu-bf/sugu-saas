import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SuguBoxMovements } from "@/features/vendor/sugubox/components/movements";
import { SuguBoxLoading } from "@/features/vendor/sugubox/components/loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendorSugubox.movements.meta");
  return { title: t("title"), description: t("description") };
}

export default function Page() {
  // The screen reads its filters and its page from the address.
  return (
    <Suspense fallback={<SuguBoxLoading />}>
      <SuguBoxMovements />
    </Suspense>
  );
}
