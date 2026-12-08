import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ComplianceContent } from "./compliance-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lanaya");
  return { title: t("meta.compliance.title"), description: t("meta.compliance.description") };
}

export default function LanabagaCompliancePage() {
  return <ComplianceContent />;
}
