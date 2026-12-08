import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SuguBoxExpeditionDetail } from "@/features/vendor/sugubox/components/details";
import { SuguBoxLoading } from "@/features/vendor/sugubox/components/loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendorSugubox.expeditionDetail.meta");
  return { title: t("title"), description: t("description") };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<SuguBoxLoading />}>
      <SuguBoxExpeditionDetail id={id} />
    </Suspense>
  );
}
