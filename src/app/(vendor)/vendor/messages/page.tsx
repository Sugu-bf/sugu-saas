import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messaging");
  return { title: t("meta.list.title"), description: t("meta.list.description") };
}

/** The screen is drawn by the layout of this segment. */
export default function VendorMessagesPage() {
  return null;
}
