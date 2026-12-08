import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProductForm } from "@/features/vendor/catalog/form/product-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendorCatalog.create.meta");
  return { title: t("title"), description: t("description") };
}

export default function CreateProductPage() {
  return <ProductForm />;
}
