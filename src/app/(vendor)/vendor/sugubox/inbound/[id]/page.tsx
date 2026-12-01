import { Suspense } from "react";
import type { Metadata } from "next";
import { SuguBoxReceptionDetail } from "@/features/vendor/sugubox/components/details";
import { SuguBoxLoading } from "@/features/vendor/sugubox/components/loading";

export const metadata: Metadata = {
  title: "Réception Feredia Box · Espace vendeur",
  description: "Le contrôle d'une réception, article par article.",
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<SuguBoxLoading />}>
      <SuguBoxReceptionDetail id={id} />
    </Suspense>
  );
}
