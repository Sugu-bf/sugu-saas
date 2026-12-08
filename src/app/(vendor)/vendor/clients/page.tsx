import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClientsLoading, ClientsScreen } from "@/features/vendor/clients/components/screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendor.clients.page");
  return { title: t("title"), description: t("description") };
}

export default function Page() {
  // The screen reads its filters, its page and the open sheet from the address.
  return (
    <Suspense fallback={<ClientsLoading />}>
      <ClientsScreen />
    </Suspense>
  );
}
