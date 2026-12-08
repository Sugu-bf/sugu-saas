import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CourierProfileContent } from "./courier-profile-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.courierProfile.meta");
  return { title: t("title"), description: t("description") };
}

export default async function CourierProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CourierProfileContent id={id} />;
}
