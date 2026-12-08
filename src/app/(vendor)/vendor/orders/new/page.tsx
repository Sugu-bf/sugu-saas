import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CreateOrderForm } from "./create-order-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendorOrders.sale.meta");
  return { title: t("title"), description: t("description") };
}

export default function CreateOrderPage() {
  return <CreateOrderForm />;
}
