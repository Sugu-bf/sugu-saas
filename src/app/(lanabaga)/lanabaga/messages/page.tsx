import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lanaya");
  return { title: t("meta.inbox.title"), description: t("meta.inbox.description") };
}

/** The screen is drawn by the layout of this segment. */
export default function LanabagaMessagesPage() {
  return null;
}
