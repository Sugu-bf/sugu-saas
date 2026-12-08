import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AddDocumentContent } from "./add-document-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("meta.addDocument.title"), description: t("meta.addDocument.description") };
}

export default function DriverAddDocumentPage() {
  // The form reads the type asked for from the address.
  return (
    <Suspense fallback={null}>
      <AddDocumentContent />
    </Suspense>
  );
}
