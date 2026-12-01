import type { Metadata } from "next";
import { DocumentsContent } from "./documents-content";

export const metadata: Metadata = {
  title: "Documents · Espace Lanabaga",
  description: "Les pièces de votre dossier Lanabaga et leur examen par Feredia.",
};

export default function LanabagaDocumentsPage() {
  return <DocumentsContent />;
}
