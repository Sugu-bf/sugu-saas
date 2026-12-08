import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messaging");
  return { title: t("meta.conversation.title"), description: t("meta.conversation.description") };
}

/** The screen is drawn by the layout of the segment, from the address. */
export default function VendorConversationPage() {
  return null;
}
