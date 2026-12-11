"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Download, Equal, ScrollText, SearchX } from "@/components/icons";
import { Alert, Button, Card, DataTable, PageHeader, StatusBadge, Toolbar, ToolbarFilter, ToolbarSearch, suguBoxMovementType, type DataTableColumn } from "@/design-system";
import { DayFilter } from "@/features/finance/components/history";
import { exportMovements } from "../api";
import type { Movement, MovementType } from "../contract";
import { useBoardFilters, useListAddress, useMovements } from "../hooks";
import { BOX, BOX_CRUMB, BinChip, BoxPage, FilterFigure, KpiGrid, PageFailure, ProductCell, SignedQuantity, useBoxFormat, useDescribeBoxFailure, type BoxFormat } from "./bits";

type BoxT = ReturnType<typeof useTranslations<"vendorSugubox">>;

// "Mouvements", after its mock-up: the journal of the warehouse for the
// articles of the store. The quantity before and after is the one of the bin
// the movement touched, as the server computed it over the whole journal.

const PAGE_SIZES = [25, 50, 100] as const;

/** The types in the address, in French: `?type=entrees`. */
const TYPE_PARAM: Record<string, MovementType> = { entrees: "inbound", sorties: "outbound", ajustements: "adjustment", transferts: "transfer" };
const paramOf = (type: string) => Object.keys(TYPE_PARAM).find((key) => TYPE_PARAM[key] === type) ?? "";

const FIGURES = [
  { type: "inbound", icon: ArrowDownToLine },
  { type: "outbound", icon: ArrowUpFromLine },
  { type: "adjustment", icon: Equal },
  { type: "transfer", icon: ArrowLeftRight },
] as const;

function columnsOf(t: BoxT, f: BoxFormat): DataTableColumn<Movement>[] {
  return [
  {
    id: "date",
    header: t("columns.date"),
    cell: (row) => (
      <time dateTime={row.at} className="block whitespace-nowrap">
        <span className="block text-foreground">{f.day(row.at)}</span>
        <span className="block text-meta text-foreground-muted">{f.time(row.at)}</span>
      </time>
    ),
    mobileCell: (row) => f.dayTime(row.at),
  },
  { id: "product", header: t("columns.product"), mobile: "title", cell: (row) => <ProductCell name={row.name} variant={row.variant} imageUrl={row.imageUrl} /> },
  { id: "sku", header: t("columns.sku"), mobile: "subtitle", className: "hidden @5xl:table-cell", cell: (row) => <span className="whitespace-nowrap tabular-nums">{row.sku ?? "—"}</span> },
  { id: "type", header: t("columns.type"), mobile: "badge", cell: (row) => <StatusBadge domain="suguBoxMovement" code={row.type} /> },
  { id: "quantity", header: t("columns.quantity"), numeric: true, cell: (row) => <SignedQuantity value={row.quantity} /> },
  { id: "before", header: t("columns.before"), numeric: true, mobile: "detail", className: "hidden @3xl:table-cell", cell: (row) => (row.before === null ? "—" : f.units(row.before)) },
  { id: "after", header: t("columns.after"), numeric: true, cell: (row) => (row.after === null ? "—" : f.units(row.after)) },
  { id: "bin", header: t("columns.location"), cell: (row) => (row.bin ? <BinChip code={row.bin} /> : <span className="text-foreground-muted">—</span>), mobileCell: (row) => row.bin },
  { id: "by", header: t("columns.user"), mobile: "detail", className: "hidden @4xl:table-cell", cell: (row) => <span className="whitespace-nowrap">{row.by ?? "—"}</span>, mobileCell: (row) => row.by },
  {
    id: "reason",
    header: t("columns.reason"),
    mobile: "detail",
    className: "hidden @4xl:table-cell",
    cell: (row) => (
      <span className="block min-w-0">
        <span className="block text-foreground">{row.reason ?? "—"}</span>
        {row.document && (
          <Link href={row.document.kind === "inbound" ? BOX.reception(row.document.id) : BOX.expedition(row.document.id)} className="text-meta whitespace-nowrap text-primary tabular-nums underline-offset-4 hover:underline">
            {row.document.reference}
          </Link>
        )}
      </span>
    ),
    mobileCell: (row) => [row.reason, row.document?.reference].filter(Boolean).join(" · ") || null,
  },
  ];
}

export function SuguBoxMovements() {
  const t = useTranslations("vendorSugubox");
  const f = useBoxFormat();
  const describeFailure = useDescribeBoxFailure();
  const columns = useMemo(() => columnsOf(t, f), [t, f]);
  const address = useListAddress(PAGE_SIZES);
  const typeParam = address.get("type") in TYPE_PARAM ? address.get("type") : "";
  const warehouse = address.get("entrepot");
  const user = address.get("par");
  const [exporting, setExporting] = useState(false);

  const filters = {
    search: address.search,
    type: TYPE_PARAM[typeParam],
    warehouseId: warehouse || undefined,
    userId: user || undefined,
    from: address.rangeError ? undefined : address.from,
    to: address.rangeError ? undefined : address.to,
  };
  const { data, isError, error, refetch, isFetching, isPending } = useMovements({ ...filters, page: address.page, pageSize: address.pageSize });
  const options = useBoardFilters().data;
  const narrowed = Boolean(address.search || typeParam || warehouse || user || address.from || address.to);
  const reset = () => address.reset(["type", "entrepot", "par"]);

  const download = async () => {
    setExporting(true);
    try {
      await exportMovements(filters);
      toast.success(t("movements.exported"));
    } catch (failure) {
      toast.error(describeFailure(failure));
    } finally {
      setExporting(false);
    }
  };

  return (
    <BoxPage aria-busy={isFetching || undefined}>
      <PageHeader
        title={t("movements.title")}
        description={t("movements.description")}
        breadcrumbs={[BOX_CRUMB, { label: t("movements.title") }]}
        secondaryActions={[{ label: t("movements.export"), icon: Download, onSelect: download, loading: exporting, disabled: !data || data.total === 0 }]}
      />

      {isError && !data ? (
        <PageFailure error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : (
        <>
          <Card>
            <Toolbar
              collapseFilters="narrow"
              search={<ToolbarSearch value={address.typed} onValueChange={address.setTyped} onSubmit={address.submitSearch} label={t("movements.search")} />}
              activeFilterCount={[typeParam, warehouse, user, address.from, address.to].filter(Boolean).length}
              onResetFilters={reset}
              filters={
                <>
                  <ToolbarFilter
                    label={t("movements.typeFilter")}
                    hideLabelInline
                    value={typeParam}
                    onValueChange={(value) => address.update({ type: value || null })}
                    options={[{ value: "", label: t("movements.allTypes") }, ...suguBoxMovementType.options().map((option) => ({ value: paramOf(String(option.value)), label: option.label }))]}
                  />
                  <ToolbarFilter
                    label={t("list.warehouse")}
                    hideLabelInline
                    value={warehouse}
                    onValueChange={(value) => address.update({ entrepot: value || null })}
                    options={[{ value: "", label: t("list.allWarehouses") }, ...(options?.warehouses ?? []).map((entry) => ({ value: entry.id, label: entry.name }))]}
                  />
                  <ToolbarFilter
                    label={t("movements.userFilter")}
                    hideLabelInline
                    value={user}
                    onValueChange={(value) => address.update({ par: value || null })}
                    options={[{ value: "", label: t("movements.allUsers") }, ...(options?.users ?? []).map((entry) => ({ value: entry.id, label: entry.name ?? t("movements.unnamedUser") }))]}
                  />
                  <DayFilter label={t("list.from")} value={address.from} max={address.to || undefined} onValueChange={(value) => address.update({ du: value || null })} />
                  <DayFilter label={t("list.to")} value={address.to} min={address.from || undefined} onValueChange={(value) => address.update({ au: value || null })} />
                </>
              }
            />
          </Card>

          <KpiGrid label={t("movements.kpis")} columns={4}>
            {FIGURES.map(({ type, icon }) => {
              const total = data?.totals[type];
              const param = paramOf(type);
              return (
                <FilterFigure
                  key={type}
                  icon={icon}
                  label={t(`movements.figures.${type}`)}
                  value={total?.count}
                  hint={total ? (type === "transfer" ? t("movements.moved", { count: total.units }) : t("movements.net", { figure: f.signed(total.units), count: Math.abs(total.units) })) : undefined}
                  loading={isPending}
                  onSelect={() => address.update({ type: typeParam === param ? null : param })}
                  pressed={typeParam === param}
                />
              );
            })}
          </KpiGrid>

          {address.rangeError && <Alert tone="warning" title={t("filters.rangeError")} />}

          <DataTable
            caption={t("movements.caption")}
            density="compact"
            columns={columns}
            rows={data?.rows ?? []}
            getRowId={(row) => row.id}
            state={isPending ? "loading" : "ready"}
            refreshing={isFetching}
            empty={
              narrowed
                ? { icon: SearchX, title: t("movements.emptyFilteredTitle"), description: t("movements.emptyFilteredDescription"), action: <Button onClick={reset}>{t("list.showAll")}</Button> }
                : { icon: ScrollText, title: t("movements.emptyTitle"), description: t("movements.emptyDescription") }
            }
            pagination={
              data && data.total > 0
                ? { page: data.page, pageSize: data.pageSize, total: data.total, onPageChange: address.setPage, variant: "numbered", pageSizeOptions: [...PAGE_SIZES], onPageSizeChange: address.setPageSize, itemLabel: t("movements.itemLabel") }
                : undefined
            }
          />
        </>
      )}
    </BoxPage>
  );
}
