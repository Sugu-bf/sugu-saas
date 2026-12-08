import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DeliveryDetailContent } from "./delivery-detail-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.deliveries.meta");
  return { title: t("detailTitle"), description: t("detailDescription") };
}

export default async function DeliveryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DeliveryDetailContent id={id} />;
}
