import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EditDriverForm } from "./edit-driver-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.courierForm.edit");
  return { title: t("metaTitle") };
}

export default async function EditDriverPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditDriverForm id={id} />;
}
