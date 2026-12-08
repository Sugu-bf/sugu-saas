import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CreateDriverForm } from "./create-driver-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agency.courierForm.create");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default function CreateDriverPage() {
  return <CreateDriverForm />;
}
