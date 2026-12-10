"use client";

import { use } from "react";
import { ProductTranslationsScreen } from "@/features/vendor/translations/components/product-translations-screen";

/** Translations of one product: the page the daily translation e-mail links to. */
export default function ProductTranslationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ProductTranslationsScreen productId={id} />;
}
