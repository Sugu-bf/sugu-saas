import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ApplicationContent } from "./application-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lanaya");
  return { title: t("meta.application.title"), description: t("meta.application.description") };
}

export default function LanabagaApplicationPage() {
  return <ApplicationContent />;
}
