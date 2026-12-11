"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Ban, Eye, Package, PackageCheck, PackageSearch, Truck } from "@/components/icons";
import { Alert, Button, DataTable, PageHeader, StatusBadge, Toolbar, ToolbarFilter, ToolbarSearch, type DataTableColumn } from "@/design-system";
import { ProductThumb } from "@/features/vendor/catalog/components/product-bits";
import { DayFilter } from "@/features/finance/components/history";
import type { Expedition } from "../contract";
import { useBoardFilters, useExpeditions, useListAddress } from "../hooks";
import { BOX, BOX_CRUMB, BoxPage, FilterFigure, KpiGrid, PageFailure, Reference, useBoxFormat, type BoxFormat } from "./bits";

type BoxT = ReturnType<typeof useTranslations<"vendorSugubox">>;

// "Expéditions", after its mock-up: the orders the warehouse prepares and
// ships for the store. The warehouse does the work; the seller follows it
// and opens the order it serves. Counters, search, filters and pages are
// the server's.

const PAGE_SIZES = [10, 25, 50] as const;

/** The statuses in the address, in French. `a-preparer` is waiting and being prepared together. */
const STATUS_PARAM: Record<string, string> = { "a-preparer": "to_prepare", pretes: "packed", expediees: "shipped", annulees: "cancelled" };
const STATUS_OPTIONS = [
  { value: "a-preparer", key: "toPrepare" },
  { value: "pretes", key: "packed" },
  { value: "expediees", key: "shipped" },
  { value: "annulees", key: "cancelled" },
] as const;

function columnsOf(t: BoxT, f: BoxFormat): DataTableColumn<Expedition>[] {
  return [
  { id: "reference", header: t("columns.reference"), mobile: "title", cell: (row) => <Link href={BOX.expedition(row.id)} className="underline-offset-4 hover:underline"><Reference>{row.reference}</Reference></Link> },
  {
    id: "order",
    header: t("columns.order"),
    mobile: "subtitle",
    cell: (row) =>
      row.order ? (
        <span className="block min-w-0">
          <Link href={`/vendor/orders/${row.order.id}`} className="font-medium whitespace-nowrap text-foreground tabular-nums underline-offset-4 hover:underline">
            {row.order.number}
          </Link>
          <span className="block text-meta whitespace-nowrap text-foreground-muted">{f.day(row.order.placedAt)}</span>
        </span>
      ) : (
        <span className="text-foreground-muted">{t("expeditions.noOrder")}</span>
      ),
    mobileCell: (row) => row.order?.number ?? t("expeditions.noOrder"),
  },
  {
    id: "destination",
    header: t("columns.destination"),
    className: "hidden @4xl:table-cell",
    cell: (row) =>
      row.destination ? (
        <span className="block min-w-0">
          <span className="block truncate text-foreground">{row.destination.city}</span>
          {row.destination.zone && <span className="block truncate text-meta text-foreground-muted">{row.destination.zone}</span>}
        </span>
      ) : (
        <span className="text-foreground-muted">—</span>
      ),
    mobileCell: (row) => (row.destination ? [row.destination.city, row.destination.zone].filter(Boolean).join(", ") : null),
  },
  {
    id: "items",
    header: t("columns.items"),
    cell: (row) => (
      <span className="block">
        <span className="block whitespace-nowrap">{t("count.items", { count: row.unitsRequested })}</span>
        {row.thumbnails.length > 0 && (
          <span className="mt-1 hidden gap-1 @3xl:flex" aria-hidden="true">
            {row.thumbnails.map((src) => (
              <ProductThumb key={src} src={src} className="size-6" />
            ))}
          </span>
        )}
      </span>
    ),
    mobileCell: (row) => t("count.items", { count: row.unitsRequested }),
  },
  { id: "status", header: t("columns.status"), mobile: "badge", cell: (row) => <StatusBadge domain="suguBoxOutbound" code={row.status} /> },
  { id: "shipped", header: t("columns.shippedDate"), cell: (row) => <span className="whitespace-nowrap">{f.day(row.shippedAt)}</span>, mobileCell: (row) => (row.shippedAt ? f.day(row.shippedAt) : null) },
  ];
}

export function SuguBoxExpeditions() {
  const t = useTranslations("vendorSugubox");
  const f = useBoxFormat();
  const columns = useMemo(() => columnsOf(t, f), [t, f]);
  const address = useListAddress(PAGE_SIZES);
  const statusParam = address.get("statut") in STATUS_PARAM ? address.get("statut") : "";
  const city = address.get("ville");

  const { data, isError, error, refetch, isFetching, isPending } = useExpeditions({
    search: address.search,
    status: STATUS_PARAM[statusParam],
    city: city || undefined,
    from: address.rangeError ? undefined : address.from,
    to: address.rangeError ? undefined : address.to,
    page: address.page,
    pageSize: address.pageSize,
  });
  const options = useBoardFilters().data;
  const narrowed = Boolean(address.search || statusParam || city || address.from || address.to);
  const reset = () => address.reset(["statut", "ville"]);
  const figure = (param: string) => ({ onSelect: () => address.update({ statut: statusParam === param ? null : param }), pressed: statusParam === param, loading: isPending });

  return (
    <BoxPage aria-busy={isFetching || undefined}>
      <PageHeader
        title={t("expeditions.title")}
        description={t("expeditions.description")}
        breadcrumbs={[BOX_CRUMB, { label: t("expeditions.title") }]}
      />

      {isError && !data ? (
        <PageFailure error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : (
        <>
          <Toolbar
            collapseFilters="narrow"
            search={<ToolbarSearch value={address.typed} onValueChange={address.setTyped} onSubmit={address.submitSearch} label={t("expeditions.search")} />}
            activeFilterCount={[statusParam, city, address.from, address.to].filter(Boolean).length}
            onResetFilters={reset}
            filters={
              <>
                <ToolbarFilter
                  label={t("list.status")}
                  hideLabelInline
                  value={statusParam}
                  onValueChange={(value) => address.update({ statut: value || null })}
                  options={[{ value: "", label: t("list.allStatuses") }, ...STATUS_OPTIONS.map((option) => ({ value: option.value, label: t(`expeditions.statusOptions.${option.key}`) }))]}
                />
                <ToolbarFilter
                  label={t("expeditions.destination")}
                  hideLabelInline
                  value={city}
                  onValueChange={(value) => address.update({ ville: value || null })}
                  options={[{ value: "", label: t("expeditions.allDestinations") }, ...(options?.cities ?? []).map((entry) => ({ value: entry, label: entry }))]}
                />
                <DayFilter label={t("list.from")} value={address.from} max={address.to || undefined} onValueChange={(value) => address.update({ du: value || null })} />
                <DayFilter label={t("list.to")} value={address.to} min={address.from || undefined} onValueChange={(value) => address.update({ au: value || null })} />
              </>
            }
          />

          <KpiGrid label={t("expeditions.kpis")} columns={4}>
            <FilterFigure icon={Package} label={t("expeditions.figures.toPrepare")} value={data?.counts.toPrepare} {...figure("a-preparer")} />
            <FilterFigure icon={PackageCheck} label={t("expeditions.figures.packed")} value={data?.counts.packed} {...figure("pretes")} />
            <FilterFigure icon={Truck} label={t("expeditions.figures.shipped")} value={data?.counts.shipped} {...figure("expediees")} />
            <FilterFigure icon={Ban} label={t("expeditions.figures.cancelled")} value={data?.counts.cancelled} {...figure("annulees")} />
          </KpiGrid>

          {address.rangeError && <Alert tone="warning" title={t("filters.rangeError")} />}

          <DataTable
            caption={t("expeditions.caption")}
            columns={columns}
            rows={data?.rows ?? []}
            getRowId={(row) => row.id}
            state={isPending ? "loading" : "ready"}
            refreshing={isFetching}
            rowActionsLabel={t("list.actions")}
            mobileRowActions="footer"
            rowActions={(row) => (
              <Button asChild variant="outline" icon={Eye}>
                <Link href={BOX.expedition(row.id)} aria-label={t("expeditions.view", { reference: row.reference })}>
                  {t("list.view")}
                </Link>
              </Button>
            )}
            empty={
              narrowed
                ? { icon: PackageSearch, title: t("expeditions.emptyFilteredTitle"), description: t("expeditions.emptyFilteredDescription"), action: <Button onClick={reset}>{t("list.showAll")}</Button> }
                : { icon: Truck, title: t("expeditions.emptyTitle"), description: t("expeditions.emptyDescription") }
            }
            pagination={
              data && data.total > 0
                ? { page: data.page, pageSize: data.pageSize, total: data.total, onPageChange: address.setPage, variant: "numbered", pageSizeOptions: [...PAGE_SIZES], onPageSizeChange: address.setPageSize, itemLabel: t("expeditions.itemLabel") }
                : undefined
            }
          />
        </>
      )}
    </BoxPage>
  );
}
