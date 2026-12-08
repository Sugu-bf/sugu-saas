"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import {
  CircleAlert,
  CircleCheck,
  Clock,
  Download,
  ListFilter,
  Package,
  Plus,
  SlidersHorizontal,
  Truck,
  UserPlus,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  Alert,
  Button,
  DataTable,
  Dialog,
  DialogClose,
  DialogContent,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuLabel,
  Money,
  PageHeader,
  Sheet,
  SheetClose,
  SheetContent,
  SheetTrigger,
  Stat,
  Toolbar,
  ToolbarFilter,
  ToolbarSearch,
  agencyDeliveryStatus,
  type DataTableColumn,
  type SortState,
} from "@/design-system";
import { loadStateOf } from "@/lib/query/load-state";
import { replaceUrlQuery } from "@/lib/utils/replace-url-query";
import { AssignCourierDialog } from "@/features/agency/components/assign-courier-dialog";
import {
  DeliveryActionDialogs,
  statusActionOf,
  type DeliveryIntent,
} from "@/features/agency/components/delivery-actions";
import { CourierIdentity, DeliveryLink, DeliveryPayment, DeliveryStatus, Destination, Recipient } from "@/features/agency/components/delivery-bits";
import { DeliveryRowActions } from "@/features/agency/components/delivery-row-actions";
import { AgencyPage, KpiRow, TodayLabel } from "@/features/agency/components/page";
import { useCouriers } from "@/features/agency/couriers/hooks";
import {
  BULK_LIMIT,
  DELIVERY_PAGE_SIZES,
  exportDeliveriesCsv,
  type DeliveryDateFilter,
  type DeliveryPriorityFilter,
  type DeliverySortKey,
} from "@/features/agency/deliveries/api";
import {
  DELIVERY_STATUS_CODES,
  deliveryLabel,
  type BulkOutcome,
  type DeliveryOverview,
  type DeliveryRow,
  type DeliveryScope,
} from "@/features/agency/deliveries/contract";
import { useBulkDeliveryAction, useDeliveries } from "@/features/agency/deliveries/hooks";
import { describeAgencyFailure, describeRejection } from "@/features/agency/errors";
import { formatCount, formatDay, formatTime, parseDate } from "@/features/agency/format";
import { useAgencyId } from "@/features/agency/session";
import {
  CLEARED_FILTERS,
  filtersOf,
  isNarrowed,
  readListState,
  statusSelectValue,
  withStatusSelect,
  writeListState,
  type ListState,
} from "./list-state";

// ── What the page offers ────────────────────────────────────

/** The groups counted above the list. Each figure is the size of the list its card filters. */
/** Labels: `agency.deliveries.groups.<key>`. */
const GROUPS: { scope: DeliveryScope; count: keyof DeliveryOverview; key: "toAssign" | "onTheWay" | "deliveredToday" | "failed" | "late"; icon: LucideIcon }[] = [
  { scope: "to_assign", count: "toAssign", key: "toAssign", icon: Package },
  { scope: "on_the_way", count: "onTheWay", key: "onTheWay", icon: Truck },
  { scope: "delivered_today", count: "deliveredToday", key: "deliveredToday", icon: CircleCheck },
  { scope: "failed", count: "failed", key: "failed", icon: CircleAlert },
  { scope: "late", count: "late", key: "late", icon: Clock },
];

/** Labels: `agency.deliveries.filters.dates.<value or all>`. */
const DATE_FILTERS: (DeliveryDateFilter | "")[] = ["", "today", "yesterday", "week"];

/** Labels: `agency.deliveries.filters.priorities.<value or all>`. */
const PRIORITY_FILTERS: (DeliveryPriorityFilter | "")[] = ["", "urgent", "normal", "low"];

/** Statuses a selection can be moved to at once; the server refuses, row by row, what a single change would. */
const BULK_STATUSES = ["in_transit", "delivered", "delivery_failed", "pending"] as const;

const SORT_OF_COLUMN: Record<string, DeliverySortKey> = { status: "status", time: "created_at", amount: "shipping_amount" };
const COLUMN_OF_SORT: Record<DeliverySortKey, string> = { status: "status", created_at: "time", shipping_amount: "amount", eta: "time" };

// ── Rows ────────────────────────────────────────────────────

function CreatedAt({ iso }: { iso: string | null }) {
  const locale = useLocale();
  const date = parseDate(iso);
  if (!date) return <span className="text-foreground-muted">—</span>;
  const today = new Date().toDateString() === date.toDateString();
  return (
    <span className="flex flex-col whitespace-nowrap tabular-nums">
      <time dateTime={iso ?? undefined}>{formatTime(iso, locale)}</time>
      {!today && <span className="text-meta text-foreground-muted">{formatDay(iso, undefined, locale)}</span>}
    </span>
  );
}

/**
 * Left out of the table while it is narrower than 1088px (a 1280px screen with
 * the menu open): nine columns do not fit there. Both are on the page of the
 * delivery, and in the cards of a phone.
 */
const NARROW_HIDDEN = "@2xl:hidden @[68rem]:table-cell";

function columnsOf(t: (key: "number" | "client" | "address" | "status" | "courier" | "payment" | "time" | "amount" | "noRecipient") => string): DataTableColumn<DeliveryRow>[] {
  return [

  {
    id: "reference",
    header: t("number"),
    mobile: "title",
    className: "whitespace-nowrap",
    cell: (delivery) => <DeliveryLink delivery={delivery} />,
  },
  {
    id: "client",
    header: t("client"),
    mobile: "subtitle",
    className: "@2xl:max-w-32",
    cell: (delivery) => <Recipient delivery={delivery} />,
    mobileCell: (delivery) => delivery.recipient.name ?? t("noRecipient"),
  },
  {
    id: "address",
    header: t("address"),
    className: "@2xl:max-w-36",
    cell: (delivery) => <Destination delivery={delivery} />,
    mobileCell: (delivery) => <Destination delivery={delivery} icon={false} wrap />,
  },
  {
    id: "status",
    header: t("status"),
    sortable: true,
    mobile: "badge",
    cell: (delivery) => <DeliveryStatus delivery={delivery} late="icon" />,
    mobileCell: (delivery) => <DeliveryStatus delivery={delivery} stacked />,
  },
  {
    id: "courier",
    header: t("courier"),
    className: "@2xl:max-w-32",
    // As the mock-up names a courier in this column: « Moussa K. ». The cards of a phone have room for the whole name.
    cell: (delivery) => <CourierIdentity courier={delivery.courier} short />,
    mobileCell: (delivery) => <CourierIdentity courier={delivery.courier} />,
  },
  {
    id: "payment",
    header: t("payment"),
    mobile: "detail",
    className: NARROW_HIDDEN,
    cell: (delivery) => <DeliveryPayment delivery={delivery} />,
  },
  {
    id: "time",
    header: t("time"),
    sortable: true,
    mobile: "detail",
    className: NARROW_HIDDEN,
    cell: (delivery) => <CreatedAt iso={delivery.createdAt} />,
  },
  {
    id: "amount",
    header: t("amount"),
    numeric: true,
    sortable: true,
    cell: (delivery) => <Money francs={delivery.feeFrancs} className="font-medium" />,
  },
  ];
}

// ── Page ────────────────────────────────────────────────────

export function DeliveriesContent() {
  const t = useTranslations("agency.deliveries");
  const locale = useLocale();
  const columns = useMemo(() => columnsOf((key) => t(`columns.${key}`)), [t]);
  const statusOptions = [
    { value: "", label: t("filters.allStatuses") },
    // What the dashboard lists first: late, to accept, to assign or failed.
    { value: "needs_action", label: t("filters.needsAction") },
    { value: "to_accept", label: agencyDeliveryStatus.resolve("to_accept").label },
    ...DELIVERY_STATUS_CODES.map((code) => ({ value: code as string, label: agencyDeliveryStatus.resolve(code).label })),
  ];
  const dateOptions = DATE_FILTERS.map((value) => ({ value, label: t(`filters.dates.${value || "all"}`) }));
  const priorityOptions = PRIORITY_FILTERS.map((value) => ({ value, label: t(`filters.priorities.${value || "all"}`) }));
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const agencyId = useAgencyId();

  // The list state lives here and is mirrored in the URL: a reload, a shared
  // link or "back" from a delivery lands on the same filters, sort and page.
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

  const filters = useMemo(() => filtersOf(state), [state]);
  const deliveries = useDeliveries({ ...filters, page: state.page, pageSize: state.pageSize });
  // Names for the courier filter. A filter that fails to load is left out; the list does not depend on it.
  const couriers = useCouriers({ page: 1, pageSize: 100, sort: "name", direction: "asc" });
  const bulk = useBulkDeliveryAction();

  const [intent, setIntent] = useState<DeliveryIntent | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [refused, setRefused] = useState<{ done: string; outcome: BulkOutcome; names: Record<string, string> } | null>(null);
  const [exporting, setExporting] = useState<"all" | "selection" | null>(null);

  const page = deliveries.data;
  const loadState = loadStateOf(deliveries);
  const overview = page?.overview ?? null;
  const narrowed = isNarrowed(state);
  const moreFilterCount = (state.courier ? 1 : 0) + (state.priority ? 1 : 0);
  const activeFilterCount = (statusSelectValue(state) ? 1 : 0) + (state.date ? 1 : 0) + (state.zone ? 1 : 0) + moreFilterCount;

  const zoneOptions = useMemo(
    () => [{ value: "", label: t("filters.allZones") }, ...(page?.zones ?? []).map((zone) => ({ value: zone.id, label: `${zone.name} (${zone.count})` }))],
    [page?.zones, t],
  );
  const courierOptions = useMemo(
    () => [{ value: "", label: t("filters.allCouriers") }, ...(couriers.data?.rows ?? []).map((courier) => ({ value: courier.userId, label: courier.name }))],
    [couriers.data, t],
  );

  const clearFilters = () => setState({ ...CLEARED_FILTERS });

  async function runExport(scope: "all" | "selection") {
    if (!agencyId) return;
    setExporting(scope);
    try {
      await exportDeliveriesCsv(agencyId, filters, scope === "selection" ? selectedIds : undefined);
      toast.success(scope === "selection" ? t("export.selectionDone") : t("export.allDone"));
    } catch (error) {
      toast.error(t("export.failed", { reason: describeAgencyFailure(error, locale).message }));
    } finally {
      setExporting(null);
    }
  }

  /** Reports a change made to a selection: what was done, and what the server refused, one by one. */
  function reportBulk(outcome: BulkOutcome, done: (count: number) => string) {
    const names = Object.fromEntries((page?.rows ?? []).map((row) => [row.id, deliveryLabel(row.reference, locale)]));
    if (outcome.rejected.length === 0) {
      toast.success(done(outcome.updatedCount));
    } else {
      setRefused({ done: outcome.updatedCount > 0 ? done(outcome.updatedCount) : t("bulk.noneChanged"), outcome, names });
    }
    // What was refused stays selected, to be handled otherwise.
    setSelectedIds(outcome.rejected.map((entry) => entry.id));
  }

  async function runBulkStatus(status: string) {
    const action = statusActionOf(status, locale);
    try {
      const outcome = await bulk.mutateAsync({ type: "status", ids: selectedIds, status });
      reportBulk(outcome, (count) => (action ? action.doneMany(count) : t("bulk.updated", { count })));
    } catch (error) {
      toast.error(describeAgencyFailure(error, locale).message);
    }
  }

  const sort: SortState = { columnId: COLUMN_OF_SORT[state.sort], direction: state.direction };
  const tooMany = selectedIds.length > BULK_LIMIT;

  const moreFilters = (
    <>
      <ToolbarFilter
        label={t("filters.courier")}
        hideLabelInline
        value={state.courier}
        onValueChange={(value) => setState({ courier: value })}
        options={courierOptions}
      />
      <ToolbarFilter
        label={t("filters.priority")}
        hideLabelInline
        value={state.priority}
        onValueChange={(value) => setState({ priority: value as DeliveryPriorityFilter | "" })}
        options={priorityOptions}
      />
    </>
  );

  return (
    <AgencyPage>
      <PageHeader
        title={t("title")}
        description={t("description")}
        hideDescriptionOnPhone
        meta={<TodayLabel />}
        primaryAction={{ label: t("newDelivery"), icon: Plus, href: "/agency/deliveries/new" }}
      />

      <KpiRow label={t("groupsLabel")}>
        {GROUPS.map((group) => {
          const value = overview?.[group.count];
          const delivered = group.scope === "delivered_today" && overview;
          return (
            <Stat
              layout="figure"
              key={group.scope}
              label={t(`groups.${group.key}.label`)}
              icon={group.icon}
              value={value === undefined ? "—" : formatCount(value, locale)}
              hint={delivered ? t("groups.yesterday", { count: formatCount(overview.deliveredYesterday, locale) }) : group.key === "deliveredToday" ? undefined : t(`groups.${group.key}.hint`)}
              loading={loadState === "loading"}
              pressed={state.scope === group.scope}
              onSelect={() => setState({ scope: state.scope === group.scope ? "" : group.scope, status: "" })}
            />
          );
        })}
      </KpiRow>

      {overview && overview.awaitingDecision > 0 && state.scope !== "awaiting_decision" && (
        <Alert
          tone="warning"
          actionsPlacement="end"
          title={t("awaiting.title", { count: overview.awaitingDecision, formatted: formatCount(overview.awaitingDecision, locale) })}
          actions={
            <Button size="compact" icon={ListFilter} onClick={() => setState({ ...CLEARED_FILTERS, scope: "awaiting_decision" })}>
              {t("awaiting.show")}
            </Button>
          }
        >
          {t("awaiting.body")}
        </Alert>
      )}

      <Toolbar
        className="rounded-panel border border-border bg-surface p-3"
        collapseFilters="narrow"
        search={
          <ToolbarSearch
            label={t("filters.search")}
            value={searchInput}
            onValueChange={setSearchInput}
            onSubmit={(value) => setState({ search: value.trim() })}
          />
        }
        filters={
          <>
            <ToolbarFilter
              label={t("filters.status")}
              hideLabelInline
              value={statusSelectValue(state)}
              onValueChange={(value) => setState(withStatusSelect(value, state))}
              options={statusOptions}
            />
            <ToolbarFilter
              label={t("filters.createdAt")}
              hideLabelInline
              value={state.date}
              onValueChange={(value) => setState({ date: value as DeliveryDateFilter | "" })}
              options={dateOptions}
            />
            {/* Offered only when the deliveries fall in zones: a filter with one choice filters nothing. */}
            {zoneOptions.length > 1 && (
              <ToolbarFilter label={t("filters.zone")} hideLabelInline value={state.zone} onValueChange={(value) => setState({ zone: value })} options={zoneOptions} />
            )}
            {/* In the "Filtres" sheet of a narrow screen, every filter is there; on a wide one these two sit behind "Filtres avancés". */}
            <div className="flex flex-col gap-4 group-data-[inline]/filters:hidden">{moreFilters}</div>
          </>
        }
        activeFilterCount={activeFilterCount}
        onResetFilters={clearFilters}
        actions={
          <div className="hidden @[57rem]:block">
            <Sheet>
              <SheetTrigger asChild>
                <Button icon={SlidersHorizontal}>
                  {t("filters.advanced")}
                  {moreFilterCount > 0 && (
                    <span className="rounded-pill bg-brand-subtle px-1.5 text-meta text-foreground tabular-nums">
                      {moreFilterCount}
                      <span className="sr-only"> {t("filters.active")}</span>
                    </span>
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent
                title={t("filters.advanced")}
                footer={
                  <>
                    <Button variant="quiet" icon={X} onClick={() => setState({ courier: "", priority: "" })}>
                      {t("filters.reset")}
                    </Button>
                    <SheetClose asChild>
                      <Button variant="primary">{t("filters.showResults")}</Button>
                    </SheetClose>
                  </>
                }
              >
                <div className="flex flex-col gap-4 [&>*]:w-full">{moreFilters}</div>
              </SheetContent>
            </Sheet>
          </div>
        }
        countAction={
          narrowed ? (
            <Button variant="quiet" size="compact" icon={X} onClick={clearFilters}>
              {t("showAll")}
            </Button>
          ) : undefined
        }
        count={
          narrowed ? (
            <p className="text-meta text-foreground-muted" aria-live="polite">
              {t("filtered")}
            </p>
          ) : undefined
        }
      />

      <DataTable
        caption={t("title")}
        header={{
          title: page ? t("table.count", { count: page.total, formatted: formatCount(page.total, locale) }) : t("title"),
          description: narrowed ? t("table.narrowed") : t("table.all"),
          actions: (
            <Button icon={Download} loading={exporting === "all"} disabled={exporting !== null || !agencyId} onClick={() => runExport("all")}>
              {t("export.all")}
            </Button>
          ),
        }}
        columns={columns}
        rows={page?.rows ?? []}
        getRowId={(delivery) => delivery.id}
        state={loadState}
        refreshing={deliveries.isFetching && loadState === "ready"}
        loadingRowCount={state.pageSize}
        error={{
          title: t("table.loadError"),
          description: describeAgencyFailure(deliveries.error, locale).message,
          onRetry: () => deliveries.refetch(),
          retrying: deliveries.isFetching,
        }}
        empty={
          narrowed
            ? {
                title: t("table.noMatch"),
                description: t("table.noMatchHint"),
                action: (
                  <Button icon={X} onClick={clearFilters}>
                    {t("showAll")}
                  </Button>
                ),
              }
            : {
                icon: Package,
                title: t("table.empty"),
                description: t("table.emptyHint"),
                action: (
                  <Button asChild variant="primary" icon={Plus}>
                    <Link href="/agency/deliveries/new">{t("newDelivery")}</Link>
                  </Button>
                ),
              }
        }
        sort={sort}
        onSortChange={(next) => setState({ sort: SORT_OF_COLUMN[next.columnId] ?? "created_at", direction: next.direction })}
        selection={{
          selectedIds,
          onChange: setSelectedIds,
          getRowLabel: (delivery) => t("table.rowLabel", { name: deliveryLabel(delivery.reference, locale) }),
        }}
        bulkActions={() => (
          <>
            {tooMany && (
              <p className="text-meta text-foreground-muted" role="status">
                {t("bulk.limit", { count: BULK_LIMIT })}
              </p>
            )}
            <Button size="compact" variant="primary" icon={UserPlus} disabled={tooMany || bulk.isPending} onClick={() => setBulkAssignOpen(true)}>
              {t("bulk.assign")}
            </Button>
            <DropdownMenu
              trigger={
                <Button size="compact" icon={Truck} disabled={tooMany} loading={bulk.isPending && !bulkAssignOpen}>
                  {t("bulk.changeStatus")}
                </Button>
              }
            >
              <DropdownMenuLabel>{t("bulk.moveTo")}</DropdownMenuLabel>
              {BULK_STATUSES.map((status) => {
                const action = statusActionOf(status, locale);
                return (
                  action && (
                    <DropdownMenuItem key={status} icon={action.icon} onSelect={() => runBulkStatus(status)}>
                      {agencyDeliveryStatus.resolve(status).label}
                    </DropdownMenuItem>
                  )
                );
              })}
            </DropdownMenu>
            <Button size="compact" icon={Download} loading={exporting === "selection"} disabled={exporting !== null} onClick={() => runExport("selection")}>
              {t("export.selection")}
            </Button>
          </>
        )}
        rowActionsLabel={t("table.actions")}
        density="compact"
        mobileRowActions="footer"
        rowActions={(delivery) => <DeliveryRowActions delivery={delivery} onIntent={setIntent} />}
        pagination={{
          page: state.page,
          pageSize: state.pageSize,
          total: page?.total ?? 0,
          onPageChange: (next) => setState({ page: next }),
          itemLabel: t("table.itemLabel"),
          variant: "numbered",
          pageSizeOptions: [...DELIVERY_PAGE_SIZES],
          onPageSizeChange: (pageSize) => setState({ pageSize }),
        }}
      />

      <DeliveryActionDialogs intent={intent} onClose={() => setIntent(null)} />

      <AssignCourierDialog
        open={bulkAssignOpen}
        onOpenChange={setBulkAssignOpen}
        title={t("bulk.assignTitle", { count: selectedIds.length })}
        description={t("bulk.assignDescription")}
        onAssign={async (courier) => {
          try {
            const outcome = await bulk.mutateAsync({ type: "assign", ids: selectedIds, courierUserId: courier.userId });
            reportBulk(outcome, (count) => t("bulk.assigned", { count, courier: courier.name }));
          } catch (error) {
            toast.error(describeAgencyFailure(error, locale).message);
            throw error;
          }
        }}
      />

      <Dialog open={refused !== null} onOpenChange={(open) => !open && setRefused(null)}>
        <DialogContent
          title={t("bulk.refusedTitle")}
          description={refused?.done}
          footer={
            <DialogClose asChild>
              <Button variant="primary">{t("bulk.understood")}</Button>
            </DialogClose>
          }
        >
          <ul className="flex flex-col divide-y divide-border rounded-control border border-border">
            {refused?.outcome.rejected.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-0.5 px-3 py-2">
                <span className="text-body font-medium text-foreground tabular-nums">{refused.names[entry.id] ?? t("bulk.offPage")}</span>
                <span className="text-body text-foreground-muted">{describeRejection(entry.reason)}</span>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </AgencyPage>
  );
}
