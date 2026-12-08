import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OrdersContent } from "./orders-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lanaya");
  return { title: t("meta.orders.title"), description: t("meta.orders.description") };
}

export default function LanabagaOrdersPage() {
  return <OrdersContent />;
}
