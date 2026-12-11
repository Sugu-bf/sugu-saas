"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Contact, Crown, Download, Eye, Heart, MoreHorizontal, Phone, ShoppingBag, Sparkles, UserPlus, UserSearch, Users } from "@/components/icons";
import { toast } from "sonner";
import { Button, Card, DataTable, DropdownMenu, DropdownMenuItem, ErrorState, IconButton, PageHeader, StatusBadge, Toolbar, ToolbarFilter, ToolbarSearch, cn, customerSegment, type DataTableColumn, type SortState } from "@/design-system";
import { useListAddress } from "@/features/vendor/sugubox/hooks";
import { CLIENT_PAGE_SIZES, exportClientsCsv, type ClientFilters } from "../api";
import { CLIENT_SORTS, SEGMENTS, type Client, type ClientSort, type ClientSummary } from "../contract";
import { useClientSummary, useClients } from "../hooks";
import { ClientCell, ClientsPage, Figure, KpiGrid, clientPath, describeFailure, formatDay, formatUnits, useFormatAmount, type ClientsT } from "./bits";
import { CreateClientDialog } from "./create-dialog";

const SORT_OF: Record<string, ClientSort> = { client: "name", orders: "orders", spent: "spent", lastOrder: "last_order" };
const COLUMN_OF: Record<ClientSort, string> = { name: "client", orders: "orders", spent: "spent", last_order: "lastOrder" };

const ordersOf = (client: Client) => `/vendor/orders?q=${encodeURIComponent(client.phone ?? client.name)}`;

/** A status of the phone's filter row: a pill, pressed when it is the one shown, with the count of the whole store. */
function StatusPill({ label, count, pressed, onSelect }: { label: string; count: number | undefined; pressed: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onSelect}
      className={cn(
        "inline-flex h-touch shrink-0 items-center gap-2 rounded-pill border px-3.5 text-body font-medium whitespace-nowrap transition-colors duration-100 focus-visible:-outline-offset-2",
        pressed ? "border-transparent bg-primary text-primary-foreground" : "border-border bg-surface text-foreground-muted hover:bg-surface-subtle hover:text-foreground",
      )}
    >
      {label}
      {count !== undefined && <span className={cn("rounded-pill px-2 py-0.5 text-meta font-semibold tabular-nums", pressed ? "bg-black/15" : "bg-surface-subtle")}>{count}</span>}
    </button>
  );
}

/** The rules of the segments, as the server applies them. */
function rulesText(rules: ClientSummary["rules"], t: ClientsT, formatFrancs: (value: number) => string): string {
  return t("list.rules", { vipSpent: formatFrancs(rules.vipSpent), vipOrders: rules.vipOrders, loyalOrders: rules.loyalOrders, newDays: rules.newDays, inactiveDays: rules.inactiveDays });
}

export function ClientList() {
  const t = useTranslations("vendor.clients");
  const formatFrancs = useFormatAmount();
  const locale = useLocale();
  const router = useRouter();
  const address = useListAddress(CLIENT_PAGE_SIZES);
  const here = useSearchParams().toString();
  const [creating, setCreating] = useState(false);
  const [exporting, setExporting] = useState(false);

  const segment = (SEGMENTS as readonly string[]).includes(address.get("statut")) ? address.get("statut") : "";
  const city = address.get("ville");
  const sort = (CLIENT_SORTS as readonly string[]).includes(address.get("tri")) ? (address.get("tri") as ClientSort) : undefined;
  const direction = address.get("sens") === "asc" ? "asc" : address.get("sens") === "desc" ? "desc" : undefined;
  const filters: ClientFilters = { search: address.search, segment, city, sort, direction };

  const summary = useClientSummary();
  const { data, isPending, isFetching, isError, error, refetch } = useClients({ ...filters, page: address.page, pageSize: address.pageSize });

  const counts = summary.data?.segments;
  const narrowed = Boolean(address.search || segment || city);
  const sortState: SortState | null = sort ? { columnId: COLUMN_OF[sort], direction: direction ?? (sort === "name" ? "asc" : "desc") } : null;
  // The sheet opens over the list as it is filtered: going back finds it again.
  const open = (client: Client) => router.push(clientPath(client.id, window.location.search));

  const exportList = async () => {
    setExporting(true);
    try {
      await exportClientsCsv(filters);
      toast.success(narrowed ? t("list.exportedFiltered") : t("list.exported"));
    } catch (failure) {
      toast.error(describeFailure(failure, t, "export"));
    } finally {
      setExporting(false);
    }
  };

  const columns: DataTableColumn<Client>[] = [
    {
      id: "client",
      header: t("list.columns.client"),
      mobile: "title",
      sortable: true,
      cell: (row) => <ClientCell client={row} />,
      // On a phone the customer is the way into the sheet: no "Voir" button takes the room of the name.
      mobileCell: (row) => (
        <Link href={clientPath(row.id, here)} className="block rounded-control outline-offset-2" aria-label={t("list.viewSheetOf", { name: row.name })}>
          <ClientCell client={row} />
        </Link>
      ),
    },
    { id: "segment", header: t("list.columns.segment"), mobile: "badge", cell: (row) => <StatusBadge domain="customerSegment" code={row.segment} /> },
    {
      id: "orders",
      header: t("list.columns.orders"),
      numeric: true,
      sortable: true,
      mobile: "subtitle",
      cell: (row) => formatUnits(row.orders, locale),
      mobileCell: (row) => t("list.ordersSpent", { orders: row.orders, spent: formatFrancs(row.spent) }),
    },
    { id: "spent", header: t("list.columns.spent"), numeric: true, sortable: true, mobile: "hidden", cell: (row) => <span className="font-semibold text-foreground">{formatFrancs(row.spent)}</span> },
    {
      id: "lastOrder",
      header: t("list.columns.lastOrder"),
      sortable: true,
      mobile: "field",
      cell: (row) => <span className="whitespace-nowrap">{formatDay(row.lastOrderAt, locale)}</span>,
      mobileCell: (row) => (row.lastOrderAt ? [formatDay(row.lastOrderAt, locale), row.city].filter(Boolean).join(" · ") : null),
    },
    { id: "city", header: t("list.columns.city"), mobile: "hidden", cell: (row) => row.city ?? "—" },
  ];

  return (
    <ClientsPage aria-busy={isPending}>
      <PageHeader
        title={t("list.title")}
        description={t("list.description")}
        titleAddon={summary.data ? <span className="text-body text-foreground-muted tabular-nums md:hidden">{t("list.count", { count: summary.data.total })}</span> : undefined}
        primaryAction={{ label: t("list.add"), icon: UserPlus, onSelect: () => setCreating(true) }}
        secondaryActions={[{ label: t("list.export"), icon: Download, onSelect: exportList, loading: exporting, disabled: exporting || summary.data?.total === 0 }]}
      />

      {isError && !data ? (
        <Card>
          <ErrorState title={t("list.unavailable")} description={describeFailure(error, t)} onRetry={() => refetch()} retrying={isFetching} />
        </Card>
      ) : (
        <>
          <Card>
            <Toolbar
              search={<ToolbarSearch value={address.typed} onValueChange={address.setTyped} onSubmit={address.submitSearch} label={t("list.search")} />}
              activeFilterCount={[segment, city].filter(Boolean).length}
              onResetFilters={() => address.reset(["statut", "ville"])}
              filters={
                <>
                  <ToolbarFilter
                    label={t("list.status")}
                    hideLabelInline
                    value={segment}
                    onValueChange={(value) => address.update({ statut: value || null })}
                    options={[{ value: "", label: t("list.allStatuses") }, ...customerSegment.options()]}
                  />
                  <ToolbarFilter
                    label={t("list.city")}
                    hideLabelInline
                    value={city}
                    onValueChange={(value) => address.update({ ville: value || null })}
                    options={[{ value: "", label: t("list.allCities") }, ...(summary.data?.cities ?? []).map((name) => ({ value: name, label: name }))]}
                  />
                </>
              }
            />
          </Card>

          <KpiGrid label={t("list.figures")}>
            <Figure icon={Users} label={t("list.total")} value={summary.data ? formatUnits(summary.data.total, locale) : undefined} loading={summary.isPending} onSelect={() => address.update({ statut: null })} pressed={!segment} />
            <Figure icon={Sparkles} label={t("list.newOnes", { days: summary.data?.rules.newDays ?? 30 })} value={counts ? formatUnits(counts.new ?? 0, locale) : undefined} loading={summary.isPending} onSelect={() => address.update({ statut: "new" })} pressed={segment === "new"} />
            <Figure icon={Heart} label={t("list.loyal")} value={counts ? formatUnits(counts.loyal ?? 0, locale) : undefined} loading={summary.isPending} onSelect={() => address.update({ statut: "loyal" })} pressed={segment === "loyal"} />
            <Figure icon={Crown} label={t("list.vip")} value={counts ? formatUnits(counts.vip ?? 0, locale) : undefined} loading={summary.isPending} onSelect={() => address.update({ statut: "vip" })} pressed={segment === "vip"} />
          </KpiGrid>

          {/* On a phone the statuses are a row of pills, each with the count of the whole store. */}
          <div role="group" aria-label={t("list.filterByStatus")} className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 py-0.5 md:hidden">
            <StatusPill label={t("list.all")} count={summary.data?.total} pressed={!segment} onSelect={() => address.update({ statut: null })} />
            {SEGMENTS.filter((code) => (counts?.[code] ?? 0) > 0 || code === segment).map((code) => (
              <StatusPill key={code} label={customerSegment.resolve(code).label} count={counts?.[code]} pressed={segment === code} onSelect={() => address.update({ statut: code })} />
            ))}
          </div>

          <DataTable
            caption={t("list.caption")}
            columns={columns}
            rows={data?.rows ?? []}
            getRowId={(row) => row.id}
            state={isPending ? "loading" : "ready"}
            refreshing={isFetching}
            sort={sortState}
            onSortChange={(next) => address.update({ tri: SORT_OF[next.columnId] ?? null, sens: next.direction })}
            rowActionsLabel={t("list.actions")}
            rowActions={(row) => (
              <>
                <Button size="compact" icon={Eye} onClick={() => open(row)} aria-label={t("list.viewSheetOf", { name: row.name })} className="max-md:hidden">
                  {t("list.view")}
                </Button>
                <DropdownMenu trigger={<IconButton icon={MoreHorizontal} label={t("list.moreActions", { name: row.name })} />}>
                  <DropdownMenuItem icon={Contact} onSelect={() => open(row)}>
                    {t("list.openSheet")}
                  </DropdownMenuItem>
                  <DropdownMenuItem icon={ShoppingBag} disabled={row.orders === 0} onSelect={() => router.push(ordersOf(row))}>
                    {t("list.seeOrders")}
                  </DropdownMenuItem>
                  {row.phone && (
                    <DropdownMenuItem asChild>
                      <a href={`tel:${row.phone}`}>
                        <Phone className="size-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{t("list.call")}</span>
                      </a>
                    </DropdownMenuItem>
                  )}
                </DropdownMenu>
              </>
            )}
            empty={
              narrowed
                ? { icon: UserSearch, title: t("list.noMatch.title"), description: t("list.noMatch.description"), action: <Button onClick={() => address.reset(["statut", "ville"])}>{t("list.noMatch.action")}</Button> }
                : {
                    icon: Users,
                    title: t("list.empty.title"),
                    description: t("list.empty.description"),
                    action: (
                      <Button variant="primary" icon={UserPlus} onClick={() => setCreating(true)}>
                        {t("list.add")}
                      </Button>
                    ),
                  }
            }
            pagination={
              data && data.total > 0
                ? { page: data.page, pageSize: data.pageSize, total: data.total, onPageChange: address.setPage, variant: "numbered", pageSizeOptions: [...CLIENT_PAGE_SIZES], onPageSizeChange: address.setPageSize, itemLabel: t("list.itemLabel") }
                : undefined
            }
          />

          {summary.data && <p className="text-meta text-foreground-muted">{rulesText(summary.data.rules, t, formatFrancs)} {t("list.spentNote")}</p>}
        </>
      )}

      <CreateClientDialog open={creating} onOpenChange={setCreating} onCreated={open} />
    </ClientsPage>
  );
}
