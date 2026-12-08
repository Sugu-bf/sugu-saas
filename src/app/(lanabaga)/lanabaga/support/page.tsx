import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SupportLoading, SupportScreen } from "@/features/vendor/support/components/screen";
import { LANABAGA_DESK, SupportDeskProvider } from "@/features/vendor/support/desk";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lanaya");
  return { title: t("meta.support.title"), description: t("meta.support.description") };
}

/** The support screen of the sellers, talking to the programme's desk (DEC-35). */
export default function LanabagaSupportPage() {
  return (
    <SupportDeskProvider desk={LANABAGA_DESK}>
      <Suspense fallback={<SupportLoading />}>
        <SupportScreen />
      </Suspense>
    </SupportDeskProvider>
  );
}
