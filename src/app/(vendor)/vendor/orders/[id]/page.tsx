"use client";

import { use } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowLeft, SearchX, ShieldAlert } from "@/components/icons";
import { Button, EmptyState, ErrorState } from "@/design-system";
import { useDescribeOrderFailure } from "@/features/vendor/orders/errors";
import { useOrder } from "@/features/vendor/orders/hooks";
import OrderDetailLoading from "./loading";
import { OrderDetailContent } from "./order-detail-content";

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const t = useTranslations("vendorOrders.detail");
  const describeFailure = useDescribeOrderFailure();
  const { id } = use(params);
  const order = useOrder(id);

  const backToList = (
    <Button asChild icon={ArrowLeft}>
      <Link href="/vendor/orders">{t("back")}</Link>
    </Button>
  );

  if (order.data) return <OrderDetailContent order={order.data} />;
  if (!order.isError) return <OrderDetailLoading />;

  const failure = describeFailure(order.error);

  // An order of another seller answers 404 as well: nothing tells them apart.
  if (failure.kind === "not_found") {
    return (
      <div className="sugu-ui mx-auto w-full max-w-6xl rounded-panel border border-border bg-surface">
        <EmptyState
          icon={SearchX}
          title={t("notFound.title")}
          description={t("notFound.description")}
          action={backToList}
        />
      </div>
    );
  }

  if (failure.kind === "forbidden") {
    return (
      <div className="sugu-ui mx-auto w-full max-w-6xl rounded-panel border border-border bg-surface">
        <EmptyState icon={ShieldAlert} title={t("forbidden")} description={failure.message} action={backToList} />
      </div>
    );
  }

  return (
    <div className="sugu-ui mx-auto w-full max-w-6xl rounded-panel border border-border bg-surface">
      <ErrorState
        title={t("loadError")}
        description={failure.message}
        onRetry={() => order.refetch()}
        retrying={order.isFetching}
      />
    </div>
  );
}
