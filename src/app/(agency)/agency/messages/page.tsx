import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.pages.messages");
  return { title: t("title"), description: t("description") };
}

/** The screen is drawn by the layout of this segment. */
export default function AgencyMessagesPage() {
  return null;
}
