"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Ban,
  Bike,
  BellRing,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CirclePause,
  CirclePlay,
  Coffee,
  Download,
  Eye,
  FileWarning,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Phone,
  Send,
  ShieldCheck,
  TrendingDown,
  Truck,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  DataTable,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  IconButton,
  Money,
  PageHeader,
  Skeleton,
  Stat,
  StatusBadge,
  Toolbar,
  ToolbarFilter,
  ToolbarSearch,
  cn,
  courierActivity,
  useStatusTranslator,
  type DataTableColumn,
  type SortState,
  type Tone,
} from "@/design-system";
import { loadStateOf } from "@/lib/query/load-state";
import { replaceUrlQuery } from "@/lib/utils/replace-url-query";
import { CourierActionDialogs, courierAbilities, type CourierIntent } from "@/features/agency/components/courier-actions";
import { CourierCell, SuccessRate } from "@/features/agency/components/courier-bits";
import { InvitationCode } from "@/features/agency/components/invitation-code";
import { AgencyPage, KpiRow } from "@/features/agency/components/page";
import { Panel } from "@/features/agency/components/panel";
import { exportCouriersCsv, COURIER_PAGE_SIZE } from "@/features/agency/couriers/api";
import { COURIER_ACTIVITIES, documentLabel, type Courier, type CourierActivity, type CourierAlerts } from "@/features/agency/couriers/contract";
import { useCouriers } from "@/features/agency/couriers/hooks";
import { describeAgencyFailure } from "@/features/agency/errors";
import { formatCount, formatRate, relativeTime, telHref, whatsappHref } from "@/features/agency/format";
import { useAgencyId } from "@/features/agency/session";
import { CLEARED_FILTERS, filtersOf, isNarrowed, readListState, writeListState, type ListState } from "./list-state";

// ── What the page offers ────────────────────────────────────

/** The groups counted above the list. Each figure is the size of the list its card filters. */
/** Label and hint of each group are `couriers.groups.<count>.label|hint`. */
const GROUPS: { activity: CourierActivity; count: "onDelivery" | "available" | "paused" | "toVerify"; icon: LucideIcon }[] = [
  { activity: "on_delivery", count: "onDelivery", icon: Truck },
  { activity: "available", count: "available", icon: CircleCheck },
  { activity: "paused", count: "paused", icon: Coffee },
  { activity: "to_verify", count: "toVerify", icon: CircleAlert },
];

// ── Rows ────────────────────────────────────────────────────

/** A heading of two words on two lines, over a column of figures. */
const TWO_LINES = "@2xl:[&:is(th)]:w-20 @2xl:[&:is(th)]:leading-tight @2xl:[&:is(th)]:whitespace-normal";

type AgencyT = ReturnType<typeof useTranslations<"agency">>;

function columnsOf(t: AgencyT, locale: string): DataTableColumn<Courier>[] {
  return [
  {
    id: "name",
    header: t("couriers.columns.name"),
    sortable: true,
    mobile: "title",
    className: "@2xl:max-w-44",
    cell: (courier) => <CourierCell courier={courier} />,
    mobileCell: (courier) => <CourierCell courier={courier} wrap />,
  },
  {
    id: "phone",
    header: t("couriers.columns.phone"),
    className: "whitespace-nowrap",
    cell: (courier) =>
      courier.phone ? (
        <a href={telHref(courier.phone)} className="rounded-compact tabular-nums underline-offset-2 hover:underline">
          {courier.phone}
        </a>
      ) : (
        <span className="text-foreground-muted">—</span>
      ),
  },
  { id: "activity", header: t("couriers.columns.status"), mobile: "badge", cell: (courier) => <StatusBadge domain="courierActivity" code={courier.activity} /> },
  {
    id: "quartier",
    header: t("couriers.columns.zone"),
    className: "@2xl:max-w-24",
    cell: (courier) => (courier.quartier ? <span className="block truncate">{courier.quartier}</span> : <span className="text-foreground-muted">—</span>),
    mobileCell: (courier) => courier.quartier,
  },
  // Two-line headings, as narrow as the figures under them.
  { id: "today", header: t("couriers.columns.today"), numeric: true, className: TWO_LINES, cell: (courier) => formatCount(courier.deliveriesToday, locale) },
  { id: "rate", header: t("couriers.columns.rate"), className: cn(TWO_LINES, "@2xl:[&:is(th)]:w-16"), cell: (courier) => <SuccessRate rate={courier.successRate} /> },
  { id: "revenue", header: t("couriers.columns.revenue"), numeric: true, mobile: "detail", className: TWO_LINES, cell: (courier) => <Money francs={courier.revenueTodayFrancs} /> },
  {
    id: "last",
    header: t("couriers.columns.last"),
    mobile: "detail",
    // Left out while the list is narrower than 880px (a 1440px screen with the menu open): it is on the page of the courier.
    className: cn(TWO_LINES, "whitespace-nowrap @2xl:hidden @[55rem]:table-cell"),
    cell: (courier) => relativeTime(courier.lastActivityAt, undefined, locale) ?? <span className="text-foreground-muted">—</span>,
    mobileCell: (courier) => relativeTime(courier.lastActivityAt, undefined, locale),
  },
  ];
}

// ── Alerts ──────────────────────────────────────────────────

/** The document types, in a word: an alert names the courier first (`couriers.alerts.shortDocument.<type>`). */
const SHORT_DOCUMENT = ["id_card", "driver_license", "vehicle_registration", "insurance"] as const;
const isShortDocument = (type: string): type is (typeof SHORT_DOCUMENT)[number] => (SHORT_DOCUMENT as readonly string[]).includes(type);

function AlertGroup({ title, icon: Icon, total, shown, children }: { title: string; icon: LucideIcon; total: number; shown: number; children: React.ReactNode }) {
  const t = useTranslations("agency.couriers.alerts");
  const locale = useLocale();
  return (
    <section className="flex flex-col gap-1">
      <h3 className="flex items-center gap-2 text-body font-semibold text-foreground">
        <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
        {title}
        <span className="ml-auto text-meta font-normal text-foreground-muted tabular-nums">{formatCount(total, locale)}</span>
      </h3>
      {total === 0 ? (
        <p className="text-meta text-foreground-muted">{t("nothing")}</p>
      ) : (
        <ul className="flex flex-col">{children}</ul>
      )}
      {total > shown && <p className="text-meta text-foreground-muted">{t("andOthers", { count: total - shown, formatted: formatCount(total - shown, locale) })}</p>}
    </section>
  );
}

function AlertRow({ courierId, name, employeeId, badge, tone, detail }: { courierId: string; name: string; employeeId: string | null; badge: string; tone: Tone; detail: string }) {
  return (
    <li>
      <Link href={`/agency/drivers/${courierId}`} className="group -mx-2 flex items-center gap-2.5 rounded-control px-2 py-2 hover:bg-surface-subtle">
        <Avatar name={name} size="md" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {/* The name is never cut: the badge goes under it when the two do not fit a line. */}
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-body font-medium text-foreground">{name}</span>
            <Badge tone={tone}>{badge}</Badge>
          </span>
          <span className="text-meta text-foreground-muted">{[employeeId, detail].filter(Boolean).join(" · ")}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** "Expire dans 3 jours", "Expiré depuis 2 jours", "Expire aujourd'hui". */
function expiry(daysLeft: number, t: AgencyT): string {
  if (daysLeft === 0) return t("couriers.alerts.expiresToday");
  const days = Math.abs(daysLeft);
  return daysLeft > 0 ? t("couriers.alerts.expiresIn", { count: days }) : t("couriers.alerts.expiredSince", { count: days });
}

function CourierAlertsPanel({ alerts, loading, failed }: { alerts: CourierAlerts | null; loading: boolean; failed: boolean }) {
  const t = useTranslations("agency");
  const locale = useLocale();
  const total = alerts ? alerts.documents.total + alerts.lowPerformance.total + alerts.inactive.total : 0;
  return (
    <Panel title={t("couriers.alerts.title")} icon={BellRing} tone="warning" actions={alerts && <Badge tone={total > 0 ? "warning" : "neutral"}>{formatCount(total, locale)}</Badge>}>
      {loading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
      ) : failed ? (
        <p className="text-body text-foreground-muted">{t("couriers.alerts.loadFailed")}</p>
      ) : !alerts ? (
        <p className="text-body text-foreground-muted">{t("couriers.alerts.managerOnly")}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <AlertGroup title={t("couriers.alerts.documents")} icon={FileWarning} total={alerts.documents.total} shown={alerts.documents.items.length}>
            {alerts.documents.items.map((entry) => (
              <AlertRow
                key={`${entry.courierId}-${entry.documentType}`}
                courierId={entry.courierId}
                name={entry.name}
                employeeId={entry.employeeId}
                badge={isShortDocument(entry.documentType) ? t(`couriers.alerts.shortDocument.${entry.documentType}`) : documentLabel(entry.documentType, locale)}
                tone={entry.daysLeft < 0 ? "danger" : "warning"}
                detail={expiry(entry.daysLeft, t)}
              />
            ))}
          </AlertGroup>
          <AlertGroup title={t("couriers.alerts.lowPerformance")} icon={TrendingDown} total={alerts.lowPerformance.total} shown={alerts.lowPerformance.items.length}>
            {alerts.lowPerformance.items.map((entry) => (
              <AlertRow
                key={entry.courierId}
                courierId={entry.courierId}
                name={entry.name}
                employeeId={entry.employeeId}
                badge={formatRate(entry.successRate, locale)}
                tone="danger"
                detail={t("couriers.alerts.lowRateDetail", { count: entry.totalDeliveries, formatted: formatCount(entry.totalDeliveries, locale) })}
              />
            ))}
          </AlertGroup>
          <AlertGroup title={t("couriers.alerts.inactive")} icon={UserX} total={alerts.inactive.total} shown={alerts.inactive.items.length}>
            {alerts.inactive.items.map((entry) => (
              <AlertRow
                key={entry.courierId}
                courierId={entry.courierId}
                name={entry.name}
                employeeId={entry.employeeId}
                badge={t("couriers.alerts.noDelivery")}
                tone="neutral"
                detail={t("couriers.alerts.inactiveSince", { count: entry.days, formatted: formatCount(entry.days, locale) })}
              />
            ))}
          </AlertGroup>
        </div>
      )}
    </Panel>
  );
}

// ── Page ────────────────────────────────────────────────────

export function DriversContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const agencyId = useAgencyId();
  const t = useTranslations("agency");
  const ts = useStatusTranslator();
  const locale = useLocale();
  const columns = useMemo(() => columnsOf(t, locale), [t, locale]);
  const activityOptions = useMemo(
    () => [{ value: "", label: t("couriers.allStatuses") }, ...COURIER_ACTIVITIES.map((code) => ({ value: code as string, label: courierActivity.resolve(code, ts).label }))],
    [t, ts],
  );

  // The list state lives here and is mirrored in the URL, as on the deliveries list.
  const [state, setListState] = useState<ListState>(() => readListState(searchParams));
  const setState = useCallback((patch: Partial<ListState>) => {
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
  const couriers = useCouriers({ ...filters, page: state.page, pageSize: COURIER_PAGE_SIZE });

  const [intent, setIntent] = useState<CourierIntent | null>(null);
  const [exporting, setExporting] = useState(false);

  const page = couriers.data;
  const loadState = loadStateOf(couriers);
  const overview = page?.overview ?? null;
  const narrowed = isNarrowed(state);
  const clearFilters = () => setState({ ...CLEARED_FILTERS });

  const quartierOptions = useMemo(
    () => [{ value: "", label: t("couriers.allZones") }, ...(page?.quartiers ?? []).map((entry) => ({ value: entry.name, label: `${entry.name} (${entry.count})` }))],
    [page?.quartiers, t],
  );

  async function runExport() {
    if (!agencyId) return;
    setExporting(true);
    try {
      await exportCouriersCsv(agencyId, filters);
      toast.success(t("couriers.exportDone"));
    } catch (error) {
      toast.error(t("couriers.exportFailed", { reason: describeAgencyFailure(error, locale).message }));
    } finally {
      setExporting(false);
    }
  }

  const sort: SortState | null = state.sort === "name" ? { columnId: "name", direction: state.direction } : null;

  return (
    <AgencyPage>
      <PageHeader
        title={t("couriers.title")}
        description={t("couriers.description")}
        hideDescriptionOnPhone
        primaryAction={{ label: t("couriers.newCourier"), icon: UserPlus, href: "/agency/drivers/new" }}
      />

      <KpiRow label={t("couriers.kpisLabel")}>
        <Stat
          layout="figure"
          label={t("couriers.active")}
          icon={Users}
          value={overview ? formatCount(overview.active, locale) : "—"}
          hint={overview ? t("couriers.outOf", { count: overview.total, formatted: formatCount(overview.total, locale) }) : undefined}
          loading={loadState === "loading"}
        />
        {GROUPS.map((group) => (
          <Stat
            layout="figure"
            key={group.activity}
            label={t(`couriers.groups.${group.count}.label`)}
            icon={group.icon}
            value={overview ? formatCount(overview[group.count], locale) : "—"}
            hint={t(`couriers.groups.${group.count}.hint`)}
            loading={loadState === "loading"}
            pressed={state.activity === group.activity}
            onSelect={() => setState({ activity: state.activity === group.activity ? "" : group.activity })}
          />
        ))}
      </KpiRow>

      <Toolbar
        className="rounded-panel border border-border bg-surface p-3"
        search={
          <ToolbarSearch label={t("couriers.searchLabel")} value={searchInput} onValueChange={setSearchInput} onSubmit={(value) => setState({ search: value.trim() })} />
        }
        filters={
          <>
            <ToolbarFilter
              label={t("couriers.columns.status")}
              hideLabelInline
              value={state.activity}
              onValueChange={(value) => setState({ activity: value as CourierActivity | "" })}
              options={activityOptions}
            />
            {quartierOptions.length > 1 && (
              <ToolbarFilter label={t("couriers.columns.zone")} hideLabelInline value={state.quartier} onValueChange={(value) => setState({ quartier: value })} options={quartierOptions} />
            )}
          </>
        }
        activeFilterCount={(state.activity ? 1 : 0) + (state.quartier ? 1 : 0)}
        onResetFilters={clearFilters}
        actions={
          <Button icon={Download} loading={exporting} disabled={!agencyId} onClick={runExport}>
            {t("couriers.export")}
          </Button>
        }
        countAction={
          narrowed ? (
            <Button variant="quiet" size="compact" icon={X} onClick={clearFilters}>
              {t("couriers.showAll")}
            </Button>
          ) : undefined
        }
        count={
          narrowed ? (
            <p className="text-meta text-foreground-muted" aria-live="polite">
              {t("couriers.filtered")}
            </p>
          ) : undefined
        }
      />

      {/* The alerts sit beside the list once the page itself is 1104px wide (a 1440px screen, or 1280px with the menu folded); under that, below it. */}
      <div className="@container/couriers">
        <div className="grid items-start gap-4 @[69rem]/couriers:grid-cols-[minmax(0,1fr)_16.5rem]">
        <DataTable
          caption={t("couriers.title")}
          header={{
            title: (
              <span className="inline-flex items-center gap-2">
                {t("couriers.listTitle")}
                {page && <Badge tone="neutral">{formatCount(page.total, locale)}</Badge>}
              </span>
            ),
          }}
          columns={columns}
          rows={page?.rows ?? []}
          getRowId={(courier) => courier.id}
          state={loadState}
          refreshing={couriers.isFetching && loadState === "ready"}
          error={{
            title: t("couriers.loadFailed"),
            description: describeAgencyFailure(couriers.error, locale).message,
            onRetry: () => couriers.refetch(),
            retrying: couriers.isFetching,
          }}
          empty={
            narrowed
              ? {
                  title: t("couriers.emptyFiltered.title"),
                  description: t("couriers.emptyFiltered.description"),
                  action: (
                    <Button icon={X} onClick={clearFilters}>
                      {t("couriers.showAll")}
                    </Button>
                  ),
                }
              : {
                  icon: Bike,
                  title: t("couriers.empty.title"),
                  description: t("couriers.empty.description"),
                  action: (
                    <Button asChild variant="primary" icon={UserPlus}>
                      <Link href="/agency/drivers/new">{t("couriers.newCourier")}</Link>
                    </Button>
                  ),
                }
          }
          sort={sort}
          onSortChange={(next) => setState({ sort: "name", direction: next.direction })}
          density="compact"
          rowActionsLabel={t("couriers.rowActions")}
          rowActions={(courier) => {
            const can = courierAbilities(courier);
            return (
              <>
                {/* The name of the row opens his page: an icon that did the same took the room his name needs to be read in full. */}
                {can.assign ? (
                  <IconButton icon={Send} label={t("couriers.assignTo", { name: courier.name })} onClick={() => setIntent({ kind: "assign", courier })} />
                ) : (
                  // Keeps the menus of the rows under one another, in the table as in the cards.
                  <span className="w-control shrink-0 touch:w-touch" aria-hidden="true" />
                )}
                <DropdownMenu trigger={<IconButton icon={MoreHorizontal} label={t("couriers.moreActions", { name: courier.name })} />}>
                  <DropdownMenuItem icon={Eye} onSelect={() => router.push(`/agency/drivers/${courier.id}`)}>
                    {t("couriers.openProfile")}
                  </DropdownMenuItem>
                  {courier.phone && (
                    <DropdownMenuItem asChild>
                      <a href={telHref(courier.phone)}>
                        <Phone className="size-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{t("couriers.call")}</span>
                      </a>
                    </DropdownMenuItem>
                  )}
                  {courier.phone && (
                    <DropdownMenuItem asChild>
                      <a href={whatsappHref(courier.phone)} target="_blank" rel="noreferrer">
                        <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">WhatsApp</span>
                      </a>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem icon={Pencil} onSelect={() => router.push(`/agency/drivers/${courier.id}/edit`)}>
                    {t("couriers.editProfile")}
                  </DropdownMenuItem>
                  {can.verify && (
                    <DropdownMenuItem icon={ShieldCheck} onSelect={() => router.push(`/agency/drivers/${courier.id}#pieces`)}>
                      {t("couriers.verifyDocuments")}
                    </DropdownMenuItem>
                  )}
                  {(can.pause || can.resume || can.suspend || can.activate) && <DropdownMenuSeparator />}
                  {can.pause && (
                    <DropdownMenuItem icon={CirclePause} onSelect={() => setIntent({ kind: "pause", courier })}>
                      {t("courierActions.pause")}
                    </DropdownMenuItem>
                  )}
                  {can.resume && (
                    <DropdownMenuItem icon={CirclePlay} onSelect={() => setIntent({ kind: "resume", courier })}>
                      {t("courierActions.resume")}
                    </DropdownMenuItem>
                  )}
                  {can.activate && (
                    <DropdownMenuItem icon={UserCheck} onSelect={() => setIntent({ kind: "activate", courier })}>
                      {t("courierActions.activate")}
                    </DropdownMenuItem>
                  )}
                  {can.suspend && (
                    <DropdownMenuItem icon={Ban} tone="danger" onSelect={() => setIntent({ kind: "suspend", courier })}>
                      {t("courierActions.suspend")}
                    </DropdownMenuItem>
                  )}
                </DropdownMenu>
              </>
            );
          }}
          pagination={{
            page: state.page,
            pageSize: COURIER_PAGE_SIZE,
            total: page?.total ?? 0,
            onPageChange: (next) => setState({ page: next }),
            itemLabel: t("couriers.itemLabel"),
            variant: "numbered",
          }}
        />

        <aside aria-label={t("couriers.asideLabel")} className="grid min-w-0 items-start gap-4 md:grid-cols-2 @[69rem]/couriers:grid-cols-1">
          <CourierAlertsPanel alerts={page?.alerts ?? null} loading={loadState === "loading"} failed={loadState === "error"} />
          <InvitationCode />
        </aside>
        </div>
      </div>

      <CourierActionDialogs intent={intent} onClose={() => setIntent(null)} />
    </AgencyPage>
  );
}
