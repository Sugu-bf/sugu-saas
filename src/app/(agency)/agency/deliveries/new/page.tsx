import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CreateDeliveryForm } from "./create-delivery-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.deliveries.meta");
  return { title: t("newTitle"), description: t("newDescription") };
}

export default function NewDeliveryPage() {
  return <CreateDeliveryForm />;
}
