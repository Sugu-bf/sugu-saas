import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.pages.conversation");
  return { title: t("title"), description: t("description") };
}

/** The screen is drawn by the layout of the segment, from the address. */
export default function AgencyConversationPage() {
  return null;
}
