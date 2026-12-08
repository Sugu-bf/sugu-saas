import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DocumentsContent } from "./documents-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lanaya");
  return { title: t("meta.documents.title"), description: t("meta.documents.description") };
}

export default function LanabagaDocumentsPage() {
  return <DocumentsContent />;
}
