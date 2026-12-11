"use client";

import { use } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeft, SearchX, ShieldAlert } from "@/components/icons";
import { Button, EmptyState, ErrorState } from "@/design-system";
import { useDescribeCatalogFailure } from "@/features/vendor/catalog/errors";
import { useProduct } from "@/features/vendor/catalog/hooks";
import ProductDetailLoading from "./loading";
import { ProductDetailContent } from "./product-detail-content";

function BackToList() {
  const t = useTranslations("vendorCatalog.page");
  return (
    <Button asChild icon={ArrowLeft}>
      <Link href="/vendor/products">{t("backToList")}</Link>
    </Button>
  );
}

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const t = useTranslations("vendorCatalog.page");
  const describeFailure = useDescribeCatalogFailure();
  const { id } = use(params);
  const product = useProduct(id);

  if (product.data) return <ProductDetailContent product={product.data} />;
  if (!product.isError) return <ProductDetailLoading />;

  const failure = describeFailure(product.error);

  // A product of another seller answers 404 as well: nothing tells them apart.
  if (failure.kind === "not_found") {
    return (
      <div className="sugu-ui mx-auto w-full max-w-6xl rounded-panel border border-border bg-surface">
        <EmptyState
          icon={SearchX}
          title={t("notFound")}
          description={t("notFoundHint")}
          action={<BackToList />}
        />
      </div>
    );
  }

  if (failure.kind === "forbidden") {
    return (
      <div className="sugu-ui mx-auto w-full max-w-6xl rounded-panel border border-border bg-surface">
        <EmptyState icon={ShieldAlert} title={t("forbidden")} description={failure.message} action={<BackToList />} />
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
