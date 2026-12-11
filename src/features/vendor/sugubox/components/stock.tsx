"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowLeftRight, BarChart3, Boxes, Download, MoreHorizontal, PackageSearch } from "@/components/icons";
import { Button, Card, DataTable, DropdownMenu, DropdownMenuItem, IconButton, PageHeader, StatusBadge, Toolbar, ToolbarFilter, ToolbarSearch, type DataTableColumn } from "@/design-system";
import { exportStock } from "../api";
import type { StockItem } from "../contract";
import { useBoardFilters, useListAddress, useStock } from "../hooks";
import { BOX, BOX_CRUMB, BinChip, BoxPage, PageFailure, ProductCell, useBoxFormat, useDescribeBoxFailure } from "./bits";

// "Mon stock", after its mock-up: what the Sugu warehouse holds of each
// article, what open expeditions still have to take, what is left. Search,
// state, warehouse, order and pages are the server's.

const PAGE_SIZES = [25, 50, 100] as const;

/** The states in the address, in French: `?etat=rupture`. */
const STATE_PARAM: Record<string, string> = { "en-stock": "in_stock", "stock-faible": "low_stock", rupture: "out_of_stock", alertes: "alerts" };
const STATE_OPTIONS = [
  { value: "", key: "all" },
  { value: "en-stock", key: "inStock" },
  { value: "stock-faible", key: "low" },
  { value: "rupture", key: "out" },
  { value: "alertes", key: "alerts" },
] as const;

const SORT_PARAM: Record<string, string> = { "nom-desc": "-name", disponible: "available", "disponible-desc": "-available", recent: "-last_movement" };
const SORT_OPTIONS = [
  { value: "", key: "nameAsc" },
  { value: "nom-desc", key: "nameDesc" },
  { value: "disponible", key: "availableAsc" },
  { value: "disponible-desc", key: "availableDesc" },
  { value: "recent", key: "recent" },
] as const;

/** The last movement of an article, in the words of its column. */
const LAST_MOVEMENT = ["inbound", "outbound", "transfer", "adjustment"] as const;
const isLastMovement = (type: string | null | undefined): type is (typeof LAST_MOVEMENT)[number] => LAST_MOVEMENT.includes(type as (typeof LAST_MOVEMENT)[number]);

const movementsOf = (item: StockItem) => `${BOX.movements}?q=${encodeURIComponent(item.sku ?? item.name)}`;

export function SuguBoxStock() {
  const t = useTranslations("vendorSugubox");
  const f = useBoxFormat();
  const describeFailure = useDescribeBoxFailure();
  const router = useRouter();
  const address = useListAddress(PAGE_SIZES);
  const state = address.get("etat") in STATE_PARAM ? address.get("etat") : "";
  const sort = address.get("tri") in SORT_PARAM ? address.get("tri") : "";
  const warehouse = address.get("entrepot");
  const [exporting, setExporting] = useState(false);

  const filters = { search: address.search, state: STATE_PARAM[state], warehouseId: warehouse || undefined, sort: SORT_PARAM[sort] };
  const { data, isError, error, refetch, isFetching, isPending } = useStock({ ...filters, page: address.page, pageSize: address.pageSize });
  const options = useBoardFilters().data;
  const narrowed = Boolean(address.search || state || warehouse);

  const download = async () => {
    setExporting(true);
    try {
      await exportStock(filters);
      toast.success(t("stock.exported"));
    } catch (failure) {
      toast.error(describeFailure(failure));
    } finally {
      setExporting(false);
    }
  };

  const columns: DataTableColumn<StockItem>[] = [
    { id: "product", header: t("columns.product"), mobile: "title", cell: (row) => <ProductCell name={row.name} variant={row.variant} imageUrl={row.imageUrl} /> },
    { id: "sku", header: t("columns.sku"), mobile: "subtitle", cell: (row) => (row.sku ? <BinChip code={row.sku} /> : "—"), mobileCell: (row) => row.sku, className: "hidden @4xl:table-cell" },
    {
      id: "bins",
      header: t("columns.bin"),
      cell: (row) =>
        row.bins.length === 0 ? (
          <span className="text-foreground-muted">—</span>
        ) : (
          <span className="flex flex-wrap gap-1">
            {row.bins.map((bin) => (
              <span key={`${bin.warehouse}-${bin.code}`} title={t("stock.binTitle", { warehouse: bin.warehouse, quantity: f.units(bin.qty), code: bin.code })}>
                <BinChip code={bin.code} />
              </span>
            ))}
          </span>
        ),
    },
    { id: "available", header: t("columns.available"), numeric: true, cell: (row) => <span className="font-semibold text-foreground">{f.units(row.available)}</span> },
    { id: "reserved", header: t("columns.reserved"), numeric: true, cell: (row) => f.units(row.reserved) },
    { id: "total", header: t("columns.total"), numeric: true, cell: (row) => f.units(row.total) },
    { id: "state", header: t("columns.status"), mobile: "badge", cell: (row) => <StatusBadge domain="stock" code={row.state} /> },
    {
      id: "last",
      header: t("columns.lastMovement"),
      mobile: "detail",
      className: "hidden @5xl:table-cell",
      cell: (row) =>
        row.lastMovement ? (
          <span className="block min-w-0">
            <span className="block text-foreground">{isLastMovement(row.lastMovement.type) ? t(`stock.lastMovement.${row.lastMovement.type}`) : (row.lastMovement.label ?? t("stock.lastMovement.fallback"))}</span>
            <span className="block text-meta whitespace-nowrap text-foreground-muted">{f.dayTime(row.lastMovement.at)}</span>
          </span>
        ) : (
          <span className="text-foreground-muted">{t("stock.neverReceived")}</span>
        ),
    },
  ];

  return (
    <BoxPage aria-busy={isFetching || undefined}>
      <PageHeader
        title={t("stock.title")}
        description={t("stock.description")}
        breadcrumbs={[BOX_CRUMB, { label: t("stock.title") }]}
        secondaryActions={[{ label: t("stock.export"), icon: Download, onSelect: download, loading: exporting, disabled: !data || data.total === 0 }]}
      />

      {isError && !data ? (
        <PageFailure error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : (
        <>
          <Card>
            <Toolbar
              collapseFilters="narrow"
              search={<ToolbarSearch value={address.typed} onValueChange={address.setTyped} onSubmit={address.submitSearch} label={t("stock.search")} />}
              activeFilterCount={[state, warehouse, sort].filter(Boolean).length}
              onResetFilters={() => address.reset(["etat", "entrepot", "tri"])}
              filters={
                <>
                  <ToolbarFilter
                    label={t("stock.stateFilter")}
                    value={state}
                    onValueChange={(value) => address.update({ etat: value || null })}
                    options={STATE_OPTIONS.map((option) => ({ value: option.value, label: t(`stock.states.${option.key}`) }))}
                  />
                  <ToolbarFilter
                    label={t("list.warehouse")}
                    hideLabelInline
                    value={warehouse}
                    onValueChange={(value) => address.update({ entrepot: value || null })}
                    options={[{ value: "", label: t("list.allWarehouses") }, ...(options?.warehouses ?? []).map((entry) => ({ value: entry.id, label: entry.name }))]}
                  />
                  <ToolbarFilter
                    label={t("stock.sortFilter")}
                    value={sort}
                    onValueChange={(value) => address.update({ tri: value || null })}
                    options={SORT_OPTIONS.map((option) => ({ value: option.value, label: t(`stock.sorts.${option.key}`) }))}
                  />
                </>
              }
            />
          </Card>

          <DataTable
            caption={t("stock.caption")}
            columns={columns}
            rows={data?.rows ?? []}
            getRowId={(row) => row.id}
            state={isPending ? "loading" : "ready"}
            refreshing={isFetching}
            rowActionsLabel={t("list.actions")}
            rowActions={(row) => (
              <>
                <IconButton icon={BarChart3} label={t("stock.viewMovementsOf", { name: row.name })} onClick={() => router.push(movementsOf(row))} />
                <DropdownMenu trigger={<IconButton icon={MoreHorizontal} label={t("stock.moreActions", { name: row.name })} />}>
                  <DropdownMenuItem icon={ArrowLeftRight} onSelect={() => router.push(movementsOf(row))}>
                    {t("stock.viewMovements")}
                  </DropdownMenuItem>
                  <DropdownMenuItem icon={PackageSearch} onSelect={() => router.push(`/vendor/products/${row.productId}`)}>
                    {t("stock.openProduct")}
                  </DropdownMenuItem>
                </DropdownMenu>
              </>
            )}
            empty={
              narrowed
                ? { icon: PackageSearch, title: t("stock.emptyFilteredTitle"), description: t("stock.emptyFilteredDescription"), action: <Button onClick={() => address.reset(["etat", "entrepot", "tri"])}>{t("list.showAll")}</Button> }
                : { icon: Boxes, title: t("stock.emptyTitle"), description: t("stock.emptyDescription") }
            }
            pagination={
              data && data.total > 0
                ? { page: data.page, pageSize: data.pageSize, total: data.total, onPageChange: address.setPage, variant: "numbered", pageSizeOptions: [...PAGE_SIZES], onPageSizeChange: address.setPageSize, itemLabel: t("stock.itemLabel") }
                : undefined
            }
          />
        </>
      )}
    </BoxPage>
  );
}
