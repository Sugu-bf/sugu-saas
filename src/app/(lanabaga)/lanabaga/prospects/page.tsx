import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProspectsContent } from "./prospects-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lanaya");
  return { title: t("meta.prospects.title"), description: t("meta.prospects.description") };
}

export default function LanabagaProspectsPage() {
  return <ProspectsContent />;
}
