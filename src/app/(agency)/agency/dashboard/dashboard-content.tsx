"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowRight, ChartColumn, CircleAlert, CircleCheck, Download, HandCoins, MapPin, Package, Plus, Radio, Truck, UserPlus } from "@/components/icons";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  Money,
  PageHeader,
  Skeleton,
  Stat,
  StatusBadge,
  cn,
  type DataTableColumn,
} from "@/design-system";
import { DeliveryActionDialogs, type DeliveryIntent } from "@/features/agency/components/delivery-actions";
import { CourierIdentity, DeliveryLink, DeliveryStatus, Destination, Recipient } from "@/features/agency/components/delivery-bits";
import { DeliveryRowActions } from "@/features/agency/components/delivery-row-actions";
import { HourChart } from "@/features/agency/components/hour-chart";
import { AgencyPage, KpiMoney, KpiRow, TodayLabel } from "@/features/agency/components/page";
import { Panel } from "@/features/agency/components/panel";
import type { LiveCourier } from "@/features/agency/dashboard/contract";
import { useAgencyOverview } from "@/features/agency/dashboard/hooks";
import { exportDeliveriesCsv } from "@/features/agency/deliveries/api";
import type { DeliveryRow } from "@/features/agency/deliveries/contract";
import { describeAgencyFailure } from "@/features/agency/errors";
import { formatCount, relativeTime } from "@/features/agency/format";
import { useAgencyId, useAgencyName } from "@/features/agency/session";

const LIST = "/agency/deliveries";
/** The list of what the dashboard counts as pressing: late, to accept, to assign or failed. */
const PRESSING = `${LIST}?scope=needs_action`;

type Translate = ReturnType<typeof useTranslations<"agency.dashboard">>;

const columnsOf = (t: Translate): DataTableColumn<DeliveryRow>[] => [
  { id: "reference", header: t("columns.reference"), mobile: "title", className: "whitespace-nowrap", cell: (delivery) => <DeliveryLink delivery={delivery} /> },
  { id: "status", header: t("columns.status"), mobile: "badge", cell: (delivery) => <DeliveryStatus delivery={delivery} />, mobileCell: (delivery) => <DeliveryStatus delivery={delivery} stacked /> },
  {
    id: "recipient",
    header: t("columns.recipient"),
    mobile: "subtitle",
    className: "@2xl:max-w-40",
    cell: (delivery) => <Recipient delivery={delivery} />,
    mobileCell: (delivery) => delivery.recipient.name ?? t("columns.recipientMissing"),
  },
  {
    id: "place",
    header: t("columns.place"),
    className: "@2xl:max-w-48",
    cell: (delivery) => <Destination delivery={delivery} icon={false} />,
    mobileCell: (delivery) => <Destination delivery={delivery} icon={false} wrap />,
  },
  { id: "courier", header: t("columns.courier"), className: "@2xl:max-w-44", cell: (delivery) => <CourierIdentity courier={delivery.courier} /> },
  { id: "amount", header: t("columns.amount"), numeric: true, cell: (delivery) => <Money francs={delivery.feeFrancs} className="font-medium" /> },
];

/** A dot that says whether a courier is on the road, free, or neither. */
const DOT: Record<string, string> = { on_delivery: "bg-success-icon", available: "bg-neutral-icon" };

function LiveCourierRow({ courier }: { courier: LiveCourier }) {
  const t = useTranslations("agency.dashboard");
  const locale = useLocale();
  const moved = relativeTime(courier.lastActivityAt, undefined, locale);
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className={cn("size-2 shrink-0 rounded-pill", DOT[courier.activity] ?? "bg-neutral-border")} aria-hidden="true" />
      <Avatar name={courier.name} size="md" />
      <div className="min-w-0 flex-1">
        <Link href={`/agency/drivers/${courier.courierId}`} className="block truncate rounded-compact text-body font-medium text-foreground underline-offset-2 hover:underline">
          {courier.name}
        </Link>
        {courier.delivery?.place ? (
          <p className="flex items-center gap-1 text-meta text-foreground-muted">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            <Link href={`${LIST}/${courier.delivery.id}`} className="truncate rounded-compact underline-offset-2 hover:underline">
              {courier.delivery.place}
            </Link>
          </p>
        ) : (
          <p className="text-meta text-foreground-muted">{t("live.waiting")}</p>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        <StatusBadge domain="courierActivity" code={courier.activity} />
        {moved && <span className="text-meta text-foreground-muted tabular-nums">{moved}</span>}
      </div>
    </li>
  );
}

export function DashboardContent() {
  const t = useTranslations("agency.dashboard");
  const locale = useLocale();
  const router = useRouter();
  const agencyId = useAgencyId();
  const agencyName = useAgencyName();
  const overview = useAgencyOverview();
  const [intent, setIntent] = useState<DeliveryIntent | null>(null);
  const [exporting, setExporting] = useState(false);
  // Put away until the page is opened again: a late delivery is still late.
  const [hidden, setHidden] = useState<{ late: boolean; decisions: boolean }>({ late: false, decisions: false });

  const header = (
    <PageHeader
      title={agencyName ? t("greetingNamed", { name: agencyName }) : t("greeting")}
      description={t("description")}
      hideDescriptionOnPhone
      meta={<TodayLabel />}
      primaryAction={{ label: t("newDelivery"), icon: Plus, href: `${LIST}/new` }}
    />
  );

  if (overview.isError) {
    return (
      <AgencyPage>
        {header}
        <div className="rounded-panel border border-border bg-surface">
          <ErrorState
            title={t("loadFailed")}
            description={describeAgencyFailure(overview.error, locale).message}
            onRetry={() => overview.refetch()}
            retrying={overview.isFetching}
          />
        </div>
      </AgencyPage>
    );
  }

  /** Every pressing delivery, not only the few listed here: the file is built by the server. */
  async function exportPressing() {
    if (!agencyId) return;
    setExporting(true);
    try {
      await exportDeliveriesCsv(agencyId, { scope: "needs_action" });
      toast.success(t("exportDone"));
    } catch (error) {
      toast.error(t("exportFailed", { reason: describeAgencyFailure(error, locale).message }));
    } finally {
      setExporting(false);
    }
  }

  const data = overview.data;
  const loading = !overview.isSuccess;
  const today = data?.today;
  const groups = data?.overview;
  const count = (value: number | undefined) => (value === undefined ? "—" : formatCount(value, locale));
  const open = (scope: string) => () => router.push(`${LIST}?scope=${scope}`);

  return (
    <AgencyPage aria-busy={loading || undefined}>
      {header}

      <KpiRow label={t("kpis.label")}>
        <Stat layout="figure" label={t("kpis.toAssign")} icon={Package} value={count(groups?.toAssign)} hint={t("kpis.toAssignHint")} loading={loading} onSelect={open("to_assign")} />
        <Stat layout="figure" label={t("kpis.onTheWay")} icon={Truck} value={count(groups?.onTheWay)} hint={t("kpis.onTheWayHint")} loading={loading} onSelect={open("on_the_way")} />
        <Stat
          layout="figure"
          label={t("kpis.deliveredToday")}
          icon={CircleCheck}
          value={count(today?.delivered)}
          hint={today ? t("kpis.deliveredTodayHint", { count: today.created, formatted: formatCount(today.created, locale) }) : undefined}
          loading={loading}
          onSelect={open("delivered_today")}
        />
        <Stat
          layout="figure"
          label={t("kpis.failed")}
          icon={CircleAlert}
          value={count(today?.failed)}
          hint={t("kpis.failedHint")}
          loading={loading}
        />
        <Stat
          layout="figure"
          label={t("kpis.revenue")}
          icon={HandCoins}
          value={today ? <KpiMoney francs={today.revenueFrancs} /> : "—"}
          hint={today ? t("kpis.revenueHint", { count: today.delivered, formatted: formatCount(today.delivered, locale) }) : undefined}
          loading={loading}
        />
      </KpiRow>

      {groups && groups.late > 0 && !hidden.late && (
        <Alert
          tone="warning"
          actionsPlacement="end"
          title={t("late.title", { count: groups.late, formatted: formatCount(groups.late, locale) })}
          onDismiss={() => setHidden((current) => ({ ...current, late: true }))}
          actions={
            <Button asChild size="compact" trailingIcon={ArrowRight}>
              <Link href={`${LIST}?scope=late`}>{t("late.action")}</Link>
            </Button>
          }
        >
          {t("late.body")}
        </Alert>
      )}

      {groups && groups.awaitingDecision > 0 && !hidden.decisions && (
        <Alert
          tone="info"
          actionsPlacement="end"
          title={t("decisions.title", { count: groups.awaitingDecision, formatted: formatCount(groups.awaitingDecision, locale) })}
          onDismiss={() => setHidden((current) => ({ ...current, decisions: true }))}
          actions={
            <Button asChild size="compact" trailingIcon={ArrowRight}>
              <Link href={`${LIST}?scope=awaiting_decision`}>{t("decisions.action")}</Link>
            </Button>
          }
        >
          {t("decisions.body")}
        </Alert>
      )}

      <DataTable
        caption={t("priority.title")}
        header={{
          title: (
            <span className="inline-flex items-center gap-2">
              {t("priority.title")}
              {data && <Badge tone={data.priority.total > 0 ? "warning" : "neutral"}>{formatCount(data.priority.total, locale)}</Badge>}
            </span>
          ),
          description:
            data && data.priority.total > data.priority.rows.length
              ? t("priority.descriptionTop", { shown: data.priority.rows.length, total: formatCount(data.priority.total, locale) })
              : t("priority.description"),
          actions: (
            <>
              <Button icon={Download} loading={exporting} disabled={!data || data.priority.total === 0} onClick={exportPressing}>
                {t("priority.export")}
              </Button>
              <Button asChild variant="outline" trailingIcon={ArrowRight}>
                <Link href={PRESSING}>{t("priority.seeAll")}</Link>
              </Button>
            </>
          ),
        }}
        columns={columnsOf(t)}
        rows={data?.priority.rows ?? []}
        getRowId={(delivery) => delivery.id}
        state={loading ? "loading" : "ready"}
        loadingRowCount={5}
        empty={{
          icon: CircleCheck,
          title: t("priority.emptyTitle"),
          description: t("priority.emptyDescription"),
        }}
        rowActionsLabel={t("priority.actionColumn")}
        density="compact"
        mobileRowActions="footer"
        rowActions={(delivery) => <DeliveryRowActions delivery={delivery} onIntent={setIntent} followLabel={t("priority.follow")} className="min-w-28" />}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={t("activity.title")} icon={ChartColumn} description={t("activity.description")}>
          {loading ? (
            <Skeleton className="h-56 w-full" />
          ) : data && data.activityByHour.some((entry) => entry.delivered + entry.failed > 0) ? (
            <HourChart hours={data.activityByHour} />
          ) : (
            <EmptyState title={t("activity.emptyTitle")} description={t("activity.emptyDescription")} className="py-8" />
          )}
        </Panel>

        <Panel
          title={t("live.title")}
          icon={Radio}
          description={t("live.description")}
          actions={
            <Button asChild size="compact" trailingIcon={ArrowRight}>
              <Link href="/agency/drivers">{t("live.seeCouriers")}</Link>
            </Button>
          }
        >
          {loading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-10 w-full" />
              ))}
            </div>
          ) : data && data.couriers.live.length > 0 ? (
            <ul className="-my-2.5 divide-y divide-border">
              {data.couriers.live.map((courier) => (
                <LiveCourierRow key={courier.courierId} courier={courier} />
              ))}
            </ul>
          ) : (
            <EmptyState
              title={t("live.emptyTitle")}
              description={
                data && data.couriers.overview.total === 0
                  ? t("live.emptyNoCouriers")
                  : t("live.emptyNoneActive")
              }
              action={
                <Button asChild icon={UserPlus}>
                  <Link href="/agency/drivers/new">{t("live.newCourier")}</Link>
                </Button>
              }
              className="py-8"
            />
          )}
        </Panel>
      </div>

      <DeliveryActionDialogs intent={intent} onClose={() => setIntent(null)} />
    </AgencyPage>
  );
}
