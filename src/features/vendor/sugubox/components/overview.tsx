"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowDownToLine, ArrowUpFromLine, Box, Clock, ClipboardList, PackageOpen, Truck, TriangleAlert } from "@/components/icons";
import { Button, DataTable, PageHeader, StatusBadge, cn, iconTileClass, suguBoxMovementType, type DataTableColumn } from "@/design-system";
import type { Expedition, Movement, Reception, StockItem } from "../contract";
import { useSummary } from "../hooks";
import { BOX, BOX_CRUMB, BoxPage, FigureCard, KpiGrid, PageFailure, ProductCell, Reference, useBoxFormat, useDescribeBoxFailure, type BoxFormat } from "./bits";

type OverviewT = ReturnType<typeof useTranslations<"vendorSugubox">>;

// Overview of Sugu Box, after its mock-up: five figures, each with the list
// behind it, then the last receptions, the last expeditions, the articles
// running low, and the last movements of the journal.

const seeAll = (href: string, label: string, text: string) => (
  <Button asChild variant="secondary" size="compact">
    <Link href={href} aria-label={label}>
      {text}
    </Link>
  </Button>
);

function columnsOf(t: OverviewT, f: BoxFormat) {
const receptionColumns: DataTableColumn<Reception>[] = [
  { id: "reference", header: t("columns.receptionNumber"), mobile: "title", cell: (row) => <Link href={BOX.reception(row.id)} className="underline-offset-4 hover:underline"><Reference>{row.reference}</Reference></Link> },
  { id: "warehouse", header: t("columns.warehouse"), mobile: "subtitle", cell: (row) => row.warehouse?.name ?? "—", className: "hidden @xl:table-cell" },
  { id: "units", header: t("columns.items"), numeric: true, cell: (row) => f.units(row.unitsExpected) },
  { id: "date", header: t("columns.date"), cell: (row) => <span className="whitespace-nowrap">{f.dayShortTime(row.createdAt)}</span> },
  { id: "status", header: t("columns.status"), mobile: "badge", cell: (row) => <StatusBadge domain="suguBoxInbound" code={row.status} /> },
];

const expeditionColumns: DataTableColumn<Expedition>[] = [
  { id: "reference", header: t("columns.expeditionNumber"), mobile: "title", cell: (row) => <Link href={BOX.expedition(row.id)} className="underline-offset-4 hover:underline"><Reference>{row.reference}</Reference></Link> },
  { id: "customer", header: t("columns.customer"), mobile: "subtitle", cell: (row) => row.order?.customer ?? "—", className: "hidden @xl:table-cell" },
  { id: "units", header: t("columns.items"), numeric: true, cell: (row) => f.units(row.unitsRequested) },
  { id: "date", header: t("columns.date"), cell: (row) => <span className="whitespace-nowrap">{f.dayShortTime(row.createdAt)}</span> },
  { id: "status", header: t("columns.status"), mobile: "badge", cell: (row) => <StatusBadge domain="suguBoxOutbound" code={row.status} /> },
];

const alertColumns: DataTableColumn<StockItem>[] = [
  { id: "product", header: t("columns.product"), mobile: "title", cell: (row) => <ProductCell name={row.name} variant={row.variant} imageUrl={row.imageUrl} /> },
  { id: "sku", header: t("columns.sku"), mobile: "subtitle", cell: (row) => <span className="whitespace-nowrap tabular-nums">{row.sku ?? "—"}</span>, className: "hidden @xl:table-cell" },
  { id: "available", header: t("columns.currentStock"), numeric: true, cell: (row) => <span className="font-semibold text-danger-fg">{f.units(row.available)}</span> },
  { id: "threshold", header: t("columns.threshold"), numeric: true, cell: (row) => (row.threshold === null ? "—" : f.units(row.threshold)) },
  { id: "state", header: t("columns.status"), mobile: "badge", cell: (row) => <StatusBadge domain="stock" code={row.state} /> },
];
return { receptionColumns, expeditionColumns, alertColumns };
}

const ACTIVITY_ICON = { inbound: ArrowDownToLine, outbound: ArrowUpFromLine, transfer: Truck, adjustment: ClipboardList } as const;

/** What a movement says in one line: "Entrée de 12 unités", "Ajustement de −5 unités". */
function activityTitle(movement: Movement, t: OverviewT, f: BoxFormat): string {
  const type = suguBoxMovementType.resolve(movement.type);
  const label = type.known ? type.label : movement.typeLabel;
  const signed = movement.type === "adjustment" || movement.type === "transfer";
  const size = Math.abs(movement.quantity);
  const count = t("overview.units", { count: size, figure: signed ? f.signed(movement.quantity) : f.units(size) });
  return t("overview.activityTitle", { label, count });
}

export function SuguBoxOverview() {
  const t = useTranslations("vendorSugubox");
  const f = useBoxFormat();
  const describeFailure = useDescribeBoxFailure();
  const { receptionColumns, expeditionColumns, alertColumns } = useMemo(() => columnsOf(t, f), [t, f]);
  const { data, isError, error, refetch, isFetching, isPending } = useSummary();
  const loading = isPending;
  const state = loading ? "loading" : isError && !data ? "error" : "ready";
  const failure = { description: describeFailure(error), onRetry: () => refetch(), retrying: isFetching };

  return (
    <BoxPage aria-busy={isFetching || undefined}>
      <PageHeader
        title={t("overview.title")}
        description={t("overview.description")}
        breadcrumbs={[BOX_CRUMB, { label: t("overview.crumb") }]}
      />

      {isError && !data ? (
        <PageFailure error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : (
        <>
          <KpiGrid label={t("overview.kpis")} columns={5}>
            <FigureCard icon={Box} label={t("overview.figures.stock.label")} value={data?.stockUnits} unit={t("overview.figures.stock.unit")} link={{ label: t("overview.figures.stock.link"), href: BOX.stock }} loading={loading} />
            <FigureCard icon={ArrowDownToLine} label={t("overview.figures.received.label")} value={data?.receivedToday} unit={t("overview.figures.received.unit")} link={{ label: t("overview.figures.received.link"), href: BOX.receptions }} loading={loading} />
            <FigureCard icon={ArrowUpFromLine} label={t("overview.figures.toPrepare.label")} value={data?.toPrepare} unit={t("overview.figures.toPrepare.unit")} link={{ label: t("overview.figures.toPrepare.link"), href: `${BOX.expeditions}?statut=a-preparer` }} loading={loading} />
            <FigureCard icon={ClipboardList} label={t("overview.figures.orders.label")} value={data?.ordersThisMonth} unit={t("overview.figures.orders.unit")} link={{ label: t("overview.figures.orders.link"), href: "/vendor/orders" }} loading={loading} />
            <FigureCard icon={TriangleAlert} label={t("overview.figures.alerts.label")} value={data?.alerts} unit={t("overview.figures.alerts.unit")} link={{ label: t("overview.figures.alerts.link"), href: `${BOX.stock}?etat=alertes` }} loading={loading} />
          </KpiGrid>

          <div className="grid gap-4 min-[1400px]:grid-cols-2">
            <DataTable
              caption={t("overview.receptions.title")}
              header={{ title: <PanelTitle icon={PackageOpen}>{t("overview.receptions.title")}</PanelTitle>, actions: seeAll(BOX.receptions, t("overview.receptions.seeAll"), t("overview.seeAll")) }}
              columns={receptionColumns}
              rows={data?.receptions ?? []}
              getRowId={(row) => row.id}
              state={state}
              error={failure}
              loadingRowCount={5}
              tableFrom="narrow"
              density="compact"
              empty={{ icon: PackageOpen, title: t("overview.receptions.emptyTitle"), description: t("overview.receptions.emptyDescription") }}
            />
            <DataTable
              caption={t("overview.expeditions.title")}
              header={{ title: <PanelTitle icon={Truck}>{t("overview.expeditions.title")}</PanelTitle>, actions: seeAll(BOX.expeditions, t("overview.expeditions.seeAll"), t("overview.seeAll")) }}
              columns={expeditionColumns}
              rows={data?.expeditions ?? []}
              getRowId={(row) => row.id}
              state={state}
              error={failure}
              loadingRowCount={5}
              tableFrom="narrow"
              density="compact"
              empty={{ icon: Truck, title: t("overview.expeditions.emptyTitle"), description: t("overview.expeditions.emptyDescription") }}
            />
          </div>

          <div className="grid gap-4 min-[1400px]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <DataTable
              caption={t("overview.alerts.title")}
              header={{ title: <PanelTitle icon={TriangleAlert} tone="danger">{t("overview.alerts.title")}</PanelTitle>, actions: seeAll(`${BOX.stock}?etat=alertes`, t("overview.alerts.seeAll"), t("overview.seeAll")) }}
              columns={alertColumns}
              rows={data?.stockAlerts ?? []}
              getRowId={(row) => row.id}
              state={state}
              error={failure}
              loadingRowCount={5}
              tableFrom="narrow"
              density="compact"
              empty={{ icon: Box, title: t("overview.alerts.emptyTitle"), description: t("overview.alerts.emptyDescription") }}
            />

            <section aria-labelledby="sugubox-activity" className="flex min-w-0 flex-col rounded-panel border border-border bg-surface">
              <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                <h2 id="sugubox-activity" className="text-section-title text-foreground">
                  <PanelTitle icon={Clock}>{t("overview.activity.title")}</PanelTitle>
                </h2>
                {seeAll(BOX.movements, t("overview.activity.seeAll"), t("overview.seeAll"))}
              </div>
              {loading ? (
                <ul className="flex flex-col gap-3 p-4" aria-hidden="true">
                  {Array.from({ length: 5 }, (_, index) => (
                    <li key={index} className="h-10 animate-pulse rounded-control bg-surface-subtle" />
                  ))}
                </ul>
              ) : (data?.activity.length ?? 0) === 0 ? (
                <p className="px-4 py-10 text-center text-body text-foreground-muted">{t("overview.activity.empty")}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {data!.activity.map((movement) => {
                    const Icon = ACTIVITY_ICON[movement.type as keyof typeof ACTIVITY_ICON] ?? ClipboardList;
                    const tone = suguBoxMovementType.resolve(movement.type).tone;
                    return (
                      <li key={movement.id} className="flex items-start gap-3 px-4 py-3">
                        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-control", iconTileClass[tone])} aria-hidden="true">
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-label font-semibold text-foreground">{activityTitle(movement, t, f)}</span>
                          <span className="block truncate text-meta text-foreground-muted">
                            {[movement.name, movement.document?.reference ?? movement.reason].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <time dateTime={movement.at} className="shrink-0 text-meta whitespace-nowrap text-foreground-muted">
                          {f.dayShortTime(movement.at)}
                        </time>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </BoxPage>
  );
}

function PanelTitle({ icon: Icon, tone, children }: { icon: typeof Box; tone?: "danger"; children: string }) {
  return (
    <span className="flex items-center gap-2">
      <Icon className={cn("size-5 shrink-0", tone === "danger" ? "text-danger-icon" : "text-foreground")} aria-hidden="true" />
      {children}
    </span>
  );
}
