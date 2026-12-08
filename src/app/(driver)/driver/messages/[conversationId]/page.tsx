import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("meta.thread.title"), description: t("meta.thread.description") };
}

/** The screen is drawn by the layout of the segment, from the address. */
export default function CourierConversationPage() {
  return null;
}
