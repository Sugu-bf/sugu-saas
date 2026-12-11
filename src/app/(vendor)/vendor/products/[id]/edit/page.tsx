"use client";

import { use } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeft, SearchX } from "@/components/icons";
import { Button, EmptyState, ErrorState } from "@/design-system";
import { useDescribeCatalogFailure } from "@/features/vendor/catalog/errors";
import { ProductForm } from "@/features/vendor/catalog/form/product-form";
import { useProduct } from "@/features/vendor/catalog/hooks";
import ProductFormLoading from "../../new/loading";

export default function EditProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string | string[] }> }) {
  const t = useTranslations("vendorCatalog.page");
  const describeFailure = useDescribeCatalogFailure();
  const { id } = use(params);
  // `?step=photos`: the product page sends straight to what is missing.
  const { step } = use(searchParams);
  const product = useProduct(id);

  // Keyed by product: the form is built once from the stored product and is
  // not reset by a background refetch while the seller is typing.
  if (product.data) return <ProductForm key={product.data.id} product={product.data} initialStep={typeof step === "string" ? step : undefined} />;
  if (!product.isError) return <ProductFormLoading />;

  const failure = describeFailure(product.error);

  // A product of another seller answers 404 as well: nothing tells them apart.
  if (failure.kind === "not_found") {
    return (
      <div className="sugu-ui mx-auto w-full max-w-6xl rounded-panel border border-border bg-surface">
        <EmptyState
          icon={SearchX}
          title={t("notFound")}
          description={t("notFoundHint")}
          action={
            <Button asChild icon={ArrowLeft}>
              <Link href="/vendor/products">{t("backToList")}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="sugu-ui mx-auto w-full max-w-6xl rounded-panel border border-border bg-surface">
      <ErrorState
        title={t("loadError")}
        description={failure.message}
        onRetry={() => product.refetch()}
        retrying={product.isFetching}
      />
    </div>
  );
}
