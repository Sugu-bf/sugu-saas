"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle2, Download, Eye, FileDown, MoreHorizontal, Plus, ShoppingBag, X } from "@/components/icons";
import {
  Button,
  ConfirmDialog,
  DataTable,
  DropdownMenu,
  DropdownMenuItem,
  IconButton,
  Money,
  PageHeader,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Toolbar,
  ToolbarCount,
  ToolbarFilter,
  ToolbarSearch,
  orderStatus,
  type DataTableColumn,
  type SortState,
} from "@/design-system";
import { loadStateOf } from "@/lib/query/load-state";
import { replaceUrlQuery } from "@/lib/utils/replace-url-query";
import {
  downloadDeliverySlip,
  exportOrdersCsv,
  type OrderListFilters,
  type OrderOrigin,
} from "@/features/vendor/orders/api";
import { ORDER_STATUS_CODES, type OrderListItem } from "@/features/vendor/orders/contract";
import {
  DirectSaleBadge,
  OrderPayment,
  formatOrderDateShort,
  orderLabel,
} from "@/features/vendor/orders/components/order-bits";
import { useDescribeOrderFailure } from "@/features/vendor/orders/errors";
import type { OrdersT } from "@/features/vendor/orders/i18n";
import { useOrderAction, useOrderCounts, useOrders } from "@/features/vendor/orders/hooks";
import { periodBounds, readListState, writeListState, type ListState, type PeriodKey } from "./list-state";

/** Tabs always shown; the other statuses get a tab only when they hold orders. */
const MAIN_TABS = ["pending", "confirmed", "processing", "shipped", "delivered", "canceled"] as const;

const PERIOD_OPTIONS = [
  { value: "", label: "all" },
  { value: "today", label: "today" },
  { value: "7d", label: "last7" },
  { value: "30d", label: "last30" },
  { value: "month", label: "thisMonth" },
] as const satisfies readonly { value: PeriodKey; label: string }[];

const ORIGIN_OPTIONS = [
  { value: "", label: "all" },
  { value: "marketplace", label: "marketplace" },
  { value: "direct", label: "direct" },
] as const satisfies readonly { value: OrderOrigin | ""; label: string }[];

const SORT_COLUMN = { date: "placedAt", amount: "total" } as const;

function columnsOf(t: OrdersT, locale: string): DataTableColumn<OrderListItem>[] {
  return [
  {
    id: "reference",
    header: t("list.columns.order"),
    mobile: "title",
    cell: (order) => (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <Link
          href={`/vendor/orders/${order.id}`}
          className="rounded-compact font-medium whitespace-nowrap text-foreground tabular-nums underline-offset-2 hover:underline"
        >
          {orderLabel(order.reference, t)}
        </Link>
        {order.isDirect && <DirectSaleBadge />}
      </span>
    ),
  },
  {
    id: "customer",
    header: t("list.columns.customer"),
    mobile: "subtitle",
    cell: (order) => order.customerName ?? <span className="text-foreground-muted">{t("list.noCustomer")}</span>,
  },
  {
    id: "placedAt",
    header: t("list.columns.date"),
    sortable: true,
    className: "whitespace-nowrap",
    cell: (order) => <span className="tabular-nums">{formatOrderDateShort(order.placedAt, locale)}</span>,
  },
  {
    id: "items",
    header: t("list.columns.items"),
    className: "@2xl:min-w-44",
    cell: (order) => (
      <span className="line-clamp-2 text-foreground-muted">
        {order.itemsPreview
          ? t("list.itemsPreview", {
              quantity: order.itemsPreview.quantity,
              name: order.itemsPreview.name ?? t("list.unnamedItem"),
              others: order.itemsPreview.others,
            })
          : t("list.itemCount", { count: order.itemCount })}
      </span>
    ),
  },
  {
    id: "status",
    header: t("list.columns.status"),
    mobile: "badge",
    cell: (order) => <StatusBadge domain="order" code={order.status} />,
  },
  {
    id: "payment",
    header: t("list.columns.payment"),
    cell: (order) => (
      <OrderPayment paymentStatus={order.paymentStatus} codFlow={order.codFlow} codStep={order.codStep} />
    ),
  },
  {
    id: "total",
    header: t("list.columns.amount"),
    numeric: true,
    sortable: true,
    cell: (order) => <Money francs={order.totalFrancs} className="font-medium" />,
  },
  ];
}

export function OrdersContent() {
  const t = useTranslations("vendorOrders");
  const locale = useLocale();
  const describeFailure = useDescribeOrderFailure();
  const columns = useMemo(() => columnsOf(t, locale), [t, locale]);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // The list state lives here and is mirrored in the URL: a reload, a shared
  // link or "back" from a detail page lands on the same tab, search, filters,
  // sort and page. Local state first, so two quick changes never lose one.
  const [state, setListState] = useState<ListState>(() => readListState(searchParams));
  const setState = useCallback((patch: Partial<ListState>) => {
    // Any change but the page itself goes back to the first page.
    setListState((current) => ({ ...current, page: 1, ...patch }));
  }, []);

  const query = writeListState(state).toString();
  const urlQuery = writeListState(readListState(searchParams)).toString();
  const writtenQuery = useRef(urlQuery);

  useEffect(() => {
    if (query === writtenQuery.current) return;
    writtenQuery.current = query;
    replaceUrlQuery(pathname, query);
  }, [pathname, query]);

  useEffect(() => {
    // The URL changed from outside (back, forward, a link): follow it.
    if (urlQuery === writtenQuery.current) return;
    writtenQuery.current = urlQuery;
    setListState(readListState(new URLSearchParams(urlQuery)));
  }, [urlQuery]);

  const [searchInput, setSearchInput] = useState(state.search);
  const [appliedSearch, setAppliedSearch] = useState(state.search);
  if (appliedSearch !== state.search) {
    setAppliedSearch(state.search);
    setSearchInput(state.search);
  }

  const filters: OrderListFilters = useMemo(
    () => ({
      status: state.status || undefined,
      search: state.search || undefined,
      origin: state.origin || undefined,
      ...periodBounds(state.period),
      sort: state.sort,
      direction: state.direction,
    }),
    [state],
  );

  const orders = useOrders({ ...filters, page: state.page });
  const counts = useOrderCounts();
  const action = useOrderAction();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState<"all" | "selection" | null>(null);
  const [toConfirm, setToConfirm] = useState<OrderListItem | null>(null);

  const page = orders.data;
  const loadState = loadStateOf(orders);
  const activeFilterCount = (state.origin ? 1 : 0) + (state.period ? 1 : 0);
  const narrowed = Boolean(state.status || state.search || activeFilterCount);

  const tabs = useMemo(() => {
    const byStatus = counts.data?.byStatus ?? {};
    const extra = ORDER_STATUS_CODES.filter(
      (code) => !MAIN_TABS.includes(code as (typeof MAIN_TABS)[number]) && ((byStatus[code] ?? 0) > 0 || state.status === code),
    );
    return [...MAIN_TABS, ...extra];
  }, [counts.data, state.status]);

  async function runExport(scope: "all" | "selection") {
    setExporting(scope);
    try {
      await exportOrdersCsv(filters, scope === "selection" ? selectedIds : undefined);
      toast.success(scope === "selection" ? t("list.exportSelectionDone") : t("list.exportDone"));
    } catch (error) {
      toast.error(t("list.exportFailed", { reason: describeFailure(error).message }));
    } finally {
      setExporting(null);
    }
  }

  async function downloadSlip(order: OrderListItem) {
    try {
      await downloadDeliverySlip(order.id, order.reference);
    } catch (error) {
      toast.error(t("list.slipFailed", { reason: describeFailure(error).message }));
    }
  }

  async function confirmOrder(order: OrderListItem) {
    try {
      await action.mutateAsync({ id: order.id, action: "confirm" });
      toast.success(t("list.confirmed", { reference: orderLabel(order.reference, t) }));
    } catch (error) {
      toast.error(describeFailure(error).message);
      throw error;
    }
  }

  const sort: SortState = { columnId: SORT_COLUMN[state.sort], direction: state.direction };

  return (
    <div className="sugu-ui mx-auto flex w-full max-w-7xl flex-col gap-4">
      <PageHeader
        title={t("list.title")}
        description={t("list.description")}
        primaryAction={{ label: t("list.newSale"), icon: Plus, href: "/vendor/orders/new" }}
        secondaryActions={[
          {
            label: t("list.exportCsv"),
            icon: Download,
            onSelect: () => runExport("all"),
            loading: exporting === "all",
            disabled: exporting !== null,
          },
        ]}
      />

      <Tabs value={state.status || "all"} onValueChange={(value) => setState({ status: value === "all" ? "" : value })}>
        <TabsList label={t("list.tabsLabel")}>
          <TabsTrigger value="all" count={counts.data?.total}>
            {t("list.allTab")}
          </TabsTrigger>
          {tabs.map((code) => (
            <TabsTrigger key={code} value={code} count={counts.data?.byStatus[code]}>
              {orderStatus.resolve(code).label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value={state.status || "all"} className="flex flex-col gap-3">
          <Toolbar
            search={
              <ToolbarSearch
                label={t("list.searchLabel")}
                value={searchInput}
                onValueChange={setSearchInput}
                onSubmit={(value) => setState({ search: value.trim() })}
              />
            }
            filters={
              <>
                <ToolbarFilter
                  label={t("list.period.label")}
                  value={state.period}
                  onValueChange={(value) => setState({ period: value as PeriodKey })}
                  options={PERIOD_OPTIONS.map((option) => ({ value: option.value, label: t(`list.period.${option.label}`) }))}
                />
                <ToolbarFilter
                  label={t("list.origin.label")}
                  value={state.origin}
                  onValueChange={(value) => setState({ origin: value as OrderOrigin | "" })}
                  options={ORIGIN_OPTIONS.map((option) => ({ value: option.value, label: t(`list.origin.${option.label}`) }))}
                />
              </>
            }
            activeFilterCount={activeFilterCount}
            onResetFilters={() => setState({ origin: "", period: "" })}
            count={<ToolbarCount total={page?.total} noun={{ one: t("list.noun.one"), other: t("list.noun.other") }} selected={selectedIds.length} />}
            countAction={
              narrowed ? (
                <Button
                  variant="quiet"
                  size="compact"
                  icon={X}
                  onClick={() => setState({ status: "", search: "", origin: "", period: "" })}
                >
                  {t("list.showAll")}
                </Button>
              ) : undefined
            }
          />

          <DataTable
            caption={t("list.title")}
            columns={columns}
            rows={page?.rows ?? []}
            getRowId={(order) => order.id}
            state={loadState}
            refreshing={orders.isFetching && loadState === "ready"}
            error={{
              title: t("list.loadError"),
              description: describeFailure(orders.error).message,
              onRetry: () => orders.refetch(),
              retrying: orders.isFetching,
            }}
            empty={
              narrowed
                ? {
                    title: t("list.emptyFiltered.title"),
                    description: t("list.emptyFiltered.description"),
                    action: (
                      <Button icon={X} onClick={() => setState({ status: "", search: "", origin: "", period: "" })}>
                        {t("list.showAll")}
                      </Button>
                    ),
                  }
                : {
                    icon: ShoppingBag,
                    title: t("list.empty.title"),
                    description: t("list.empty.description"),
                    action: (
                      <Button asChild variant="primary" icon={Plus}>
                        <Link href="/vendor/orders/new">{t("list.newSale")}</Link>
                      </Button>
                    ),
                  }
            }
            sort={sort}
            onSortChange={(next) =>
              setState({ sort: next.columnId === "total" ? "amount" : "date", direction: next.direction })
            }
            selection={{
              selectedIds,
              onChange: setSelectedIds,
              getRowLabel: (order) => t("list.rowLabel", { reference: orderLabel(order.reference, t) }),
            }}
            bulkActions={() => (
              <Button
                size="compact"
                icon={Download}
                loading={exporting === "selection"}
                disabled={exporting !== null}
                onClick={() => runExport("selection")}
              >
                {t("list.exportSelection")}
              </Button>
            )}
            rowActions={(order) => (
              <DropdownMenu
                trigger={
                  <IconButton icon={MoreHorizontal} label={t("list.rowActions", { reference: orderLabel(order.reference, t) })} />
                }
              >
                <DropdownMenuItem icon={Eye} onSelect={() => router.push(`/vendor/orders/${order.id}`)}>
                  {t("list.open")}
                </DropdownMenuItem>
                {order.actions?.confirm && (
                  <DropdownMenuItem icon={CheckCircle2} onSelect={() => setToConfirm(order)}>
                    {t("transitions.confirm.label")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem icon={FileDown} onSelect={() => downloadSlip(order)}>
                  {t("list.slip")}
                </DropdownMenuItem>
              </DropdownMenu>
            )}
            pagination={{
              page: state.page,
              pageSize: page?.pageSize ?? 25,
              total: page?.total ?? 0,
              onPageChange: (next) => setState({ page: next }),
              itemLabel: t("list.noun.other"),
            }}
          />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={toConfirm !== null}
        onOpenChange={(open) => !open && setToConfirm(null)}
        title={t("list.confirmTitle", { reference: orderLabel(toConfirm?.reference ?? null, t) })}
        description={t("transitions.confirm.consequence")}
        confirmLabel={t("transitions.confirm.label")}
        confirmIcon={CheckCircle2}
        onConfirm={() => (toConfirm ? confirmOrder(toConfirm) : undefined)}
      />
    </div>
  );
}
