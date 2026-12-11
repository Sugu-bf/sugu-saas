"use client";

import { useState } from "react";
import { PackageSearch } from "@/components/icons";
import { useTranslations } from "next-intl";
import { Alert, DataTable, PageHeader, StatusBadge, type DataTableColumn } from "@/design-system";
import { LanayaPage, useLanayaDates } from "@/features/lanaya/components/frame";
import type { LanayaAttribution } from "@/features/lanaya/contract";
import { describeLanayaFailure } from "@/features/lanaya/errors";
import type { LanayaT } from "@/features/lanaya/i18n";
import { useFollowedOrders } from "@/features/lanaya/hooks";
import { loadStateOf } from "@/lib/query/load-state";

const PAGE_SIZE = 20;

function columns(t: LanayaT, date: (iso: string | null | undefined) => string): DataTableColumn<LanayaAttribution>[] {
  return [
  {
    id: "order",
    header: t("orders.columns.order"),
    mobile: "title",
    cell: (row) => <span className="font-medium whitespace-nowrap text-foreground tabular-nums">{row.order?.number ?? "—"}</span>,
  },
  { id: "store", header: t("orders.columns.store"), cell: (row) => row.store?.name ?? <span className="text-foreground-muted">—</span>, mobileCell: (row) => row.store?.name ?? null },
  { id: "status", header: t("orders.columns.status"), mobile: "badge", cell: (row) => (row.order ? <StatusBadge domain="order" code={row.order.status.value} /> : null) },
  { id: "placed", header: t("orders.columns.placed"), mobile: "detail", className: "whitespace-nowrap", cell: (row) => date(row.order?.placed_at) },
  { id: "since", header: t("orders.columns.since"), className: "whitespace-nowrap", cell: (row) => date(row.attributed_at) },
  ];
}

/**
 * Les commandes dont SUGU a confié le suivi au Lanabaga, pour la part d'une
 * boutique qu'il accompagne (DEC-31). Ni montant, ni acheteur, ni adresse :
 * le serveur ne les envoie pas. Une attribution retirée disparaît d'ici.
 */
export function OrdersContent() {
  const t = useTranslations("lanaya");
  const { date } = useLanayaDates();
  const [page, setPage] = useState(1);
  const orders = useFollowedOrders(page);
  const meta = orders.data?.meta;

  return (
    <LanayaPage>
      <PageHeader title={t("orders.title")} description={t("orders.description")} hideDescriptionOnPhone />
      <Alert tone="info" title={t("orders.noticeTitle")}>
        {t("orders.noticeBody")}
      </Alert>
      <DataTable
        caption={t("orders.title")}
        header={{ title: t("orders.title"), description: meta ? t("orders.count", { count: meta.total }) : undefined }}
        columns={columns(t, date)}
        rows={orders.data?.items ?? []}
        getRowId={(row) => row.id}
        state={loadStateOf(orders)}
        refreshing={orders.isFetching && orders.isSuccess}
        error={{ title: t("orders.loadError"), description: describeLanayaFailure(orders.error).message, onRetry: () => orders.refetch(), retrying: orders.isFetching }}
        empty={{ icon: PackageSearch, title: t("orders.emptyTitle"), description: t("orders.emptyDescription") }}
        pagination={meta && meta.total > PAGE_SIZE ? { page: meta.current_page, pageSize: PAGE_SIZE, total: meta.total, onPageChange: setPage, itemLabel: t("orders.itemLabel") } : undefined}
      />
    </LanayaPage>
  );
}
