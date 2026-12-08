import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SellersContent } from "./sellers-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lanaya");
  return { title: t("meta.sellers.title"), description: t("meta.sellers.description") };
}

export default function LanabagaSellersPage() {
  return <SellersContent />;
}
