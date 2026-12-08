import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LandingPageV3 } from "@/components/landing-page-v3";
import { JsonLd } from "@/components/seo/json-ld";
import {
  createPublicMetadata,
  getSeoContext,
  suguOrganizationJsonLd,
  suguProServiceJsonLd,
  suguProWebSiteJsonLd,
} from "@/lib/seo";

// ============================================================
// SEO Metadata (language of the NEXT_LOCALE cookie)
// ============================================================
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.seo");
  return createPublicMetadata({
    title: t("homeTitle"),
    description: t("homeDescription"),
    path: "/",
    seo: await getSeoContext(),
  });
}

// ============================================================
// Landing Page — Entrypoint
// ============================================================
export default async function LandingPage() {
  const seo = await getSeoContext();
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            suguOrganizationJsonLd(),
            suguProWebSiteJsonLd(seo),
            suguProServiceJsonLd(seo),
          ],
        }}
      />
      <LandingPageV3 />
    </>
  );
}
