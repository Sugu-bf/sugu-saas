"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Box, CalendarDays, Check, FileText, Link2, MapPin, Package, PackageSearch, Printer, ShoppingCart, Store, Truck, Warehouse } from "@/components/icons";
import { Alert, Badge, Button, Card, DataTable, DescriptionList, EmptyState, PageHeader, StatusBadge, cn, suguBoxOutboundStatus, type DataTableColumn } from "@/design-system";
import type { ExpeditionDetail, ExpeditionLine, ReceptionDetail, ReceptionLine } from "../contract";
import { useExpedition, useReception } from "../hooks";
import { BOX, BinChip, BoxPage, DetailSkeleton, Journey, PageFailure, ProductCell, isNotFound, useBoxFormat, type BoxFormat, type JourneyStep } from "./bits";

type BoxT = ReturnType<typeof useTranslations<"vendorSugubox">>;

// The page of one reception and of one expedition, after their mock-ups.
// Both are the warehouse's documents: the seller reads them, prints them,
// and opens the order an expedition serves. Nothing here changes them.

function NotFound({ title, back }: { title: string; back: { label: string; href: string } }) {
  const t = useTranslations("vendorSugubox.detail");
  return (
    <Card>
      <EmptyState
        icon={PackageSearch}
        title={title}
        description={t("notFoundDescription")}
        action={
          <Button asChild variant="primary">
            <Link href={back.href}>{back.label}</Link>
          </Button>
        }
      />
    </Card>
  );
}

function PanelHeading({ icon: Icon, children, actions }: { icon: typeof Box; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-section-title text-foreground">
        <Icon className="size-5 shrink-0 text-foreground" aria-hidden="true" />
        {children}
      </h2>
      {actions}
    </div>
  );
}

// ── Reception ───────────────────────────────────────────────

/** What a line says once its two quantities are compared: the check of the warehouse, in a word. */
function lineState(line: ReceptionLine, closed: boolean, t: BoxT, f: BoxFormat) {
  if (line.received >= line.expected) return <Badge tone="success" icon={Check}>{t("receptionDetail.line.conform")}</Badge>;
  if (closed) return <Badge tone="warning">{t("receptionDetail.line.gap", { gap: f.signed(line.received - line.expected) })}</Badge>;
  if (line.received > 0) return <Badge tone="info">{t("receptionDetail.line.partial")}</Badge>;
  return <Badge tone="neutral">{t("receptionDetail.line.waiting")}</Badge>;
}

function receptionSteps(reception: ReceptionDetail, t: BoxT, f: BoxFormat): JourneyStep[] {
  const { status, timeline } = reception;
  const started = Boolean(timeline.firstReceivedAt) || status === "in_progress" || status === "completed";
  const done = status === "completed";
  return [
    { label: t("receptionDetail.steps.created"), at: f.dayShortTime(timeline.createdAt), state: "done" },
    { label: t("receptionDetail.steps.waiting"), at: started ? t("receptionDetail.steps.arrived") : null, state: started ? "done" : "current" },
    { label: t("receptionDetail.steps.control"), at: timeline.firstReceivedAt ? f.dayShortTime(timeline.firstReceivedAt) : null, state: done ? "done" : started ? "current" : "upcoming" },
    { label: t("receptionDetail.steps.done"), at: timeline.completedAt ? f.dayShortTime(timeline.completedAt) : null, state: done ? "done" : "upcoming" },
  ];
}

export function SuguBoxReceptionDetail({ id }: { id: string }) {
  const t = useTranslations("vendorSugubox");
  const f = useBoxFormat();
  const { data, isError, error, refetch, isFetching, isPending } = useReception(id);
  const back = { label: t("receptionDetail.back"), href: BOX.receptions };

  if (isPending) {
    return (
      <BoxPage aria-busy>
        <DetailSkeleton />
      </BoxPage>
    );
  }
  if (isError || !data) {
    return (
      <BoxPage>
        <PageHeader title={t("receptionDetail.title")} back={back} />
        {isNotFound(error) ? <NotFound title={t("receptionDetail.notFound")} back={{ label: t("receptionDetail.backTo"), href: BOX.receptions }} /> : <PageFailure error={error} onRetry={() => refetch()} retrying={isFetching} />}
      </BoxPage>
    );
  }

  const closed = data.status === "completed" || data.status === "cancelled";
  const columns: DataTableColumn<ReceptionLine>[] = [
    { id: "product", header: t("columns.product"), mobile: "title", cell: (row) => <ProductCell name={row.name} variant={row.variant} imageUrl={row.imageUrl} /> },
    { id: "sku", header: t("columns.sku"), mobile: "subtitle", cell: (row) => <span className="whitespace-nowrap tabular-nums">{row.sku ?? "—"}</span> },
    { id: "expected", header: t("columns.expectedQty"), numeric: true, cell: (row) => f.units(row.expected) },
    { id: "received", header: t("columns.receivedQty"), numeric: true, cell: (row) => <span className="font-semibold text-foreground">{f.units(row.received)}</span> },
    { id: "state", header: t("columns.state"), mobile: "badge", cell: (row) => lineState(row, closed, t, f) },
    { id: "bin", header: t("columns.location"), cell: (row) => (row.bin ? <BinChip code={row.bin} /> : <span className="text-foreground-muted">—</span>), mobileCell: (row) => row.bin },
  ];

  return (
    <BoxPage aria-busy={isFetching || undefined}>
      <PageHeader
        title={t("receptionDetail.titleWith", { reference: data.reference })}
        back={back}
        titleAddon={<StatusBadge domain="suguBoxInbound" code={data.status} />}
        description={data.createdBy ? t("receptionDetail.createdOnBy", { date: f.dayTime(data.createdAt), by: data.createdBy }) : t("receptionDetail.createdOn", { date: f.dayTime(data.createdAt) })}
        secondaryActions={[{ label: t("detail.print"), icon: Printer, onSelect: () => window.print() }]}
      />

      {data.status === "cancelled" ? (
        <Alert tone="warning" title={t("receptionDetail.cancelledTitle")}>
          {data.timeline.cancelledAt ? t("receptionDetail.cancelledSince", { date: f.day(data.timeline.cancelledAt) }) : t("receptionDetail.cancelled")}
        </Alert>
      ) : (
        <Card className="px-2 py-4 md:px-6">
          <Journey label={t("receptionDetail.journey")} steps={receptionSteps(data, t, f)} />
        </Card>
      )}

      <Card className="grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-3 xl:grid-cols-5">
        <Fact icon={Store} label={t("receptionDetail.facts.store")} value={data.storeName ?? "—"} />
        <Fact icon={Warehouse} label={t("receptionDetail.facts.warehouse")} value={data.warehouse?.name ?? "—"} hint={data.warehouse?.code} />
        <Fact icon={CalendarDays} label={t("receptionDetail.facts.expected")} value={f.day(data.expectedAt)} />
        <Fact icon={Box} label={t("receptionDetail.facts.items")} value={f.units(data.lines)} hint={t("receptionDetail.facts.references", { count: data.lines })} />
        <Fact icon={Package} label={t("receptionDetail.facts.total")} value={f.units(data.unitsExpected)} hint={t("receptionDetail.facts.unitsHint", { received: f.units(data.unitsReceived) })} />
      </Card>

      <DataTable
        caption={t("receptionDetail.caption")}
        tableFrom="narrow"
        header={{ title: <PanelTitleText icon={FileText}>{t("receptionDetail.itemsTitle", { count: f.units(data.items.length) })}</PanelTitleText> }}
        columns={columns}
        rows={data.items}
        getRowId={(row) => row.id}
        empty={{ title: t("detail.noItems"), description: t("receptionDetail.emptyDescription") }}
      />

      <Card className="flex flex-col gap-3">
        <PanelHeading icon={FileText}>{t("receptionDetail.notes")}</PanelHeading>
        {data.notes ? <p className="rounded-control bg-surface-subtle p-3 text-body whitespace-pre-line text-foreground">{data.notes}</p> : <p className="text-body text-foreground-muted">{t("receptionDetail.noNotes")}</p>}
      </Card>
    </BoxPage>
  );
}

function Fact({ icon: Icon, label, value, hint }: { icon: typeof Box; label: string; value: string; hint?: string | null }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <Icon className="mt-0.5 size-5 shrink-0 text-foreground" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-meta text-foreground-muted">{label}</p>
        <p className="truncate text-body font-semibold text-foreground tabular-nums">{value}</p>
        {hint && <p className="text-meta text-foreground-muted">{hint}</p>}
      </div>
    </div>
  );
}

function PanelTitleText({ icon: Icon, children }: { icon: typeof Box; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <Icon className="size-5 shrink-0 text-foreground" aria-hidden="true" />
      {children}
    </span>
  );
}

// ── Expedition ──────────────────────────────────────────────

const EXPEDITION_WORDS = ["pending", "picking", "packed", "shipped", "cancelled"] as const;
const hasWords = (status: string): status is (typeof EXPEDITION_WORDS)[number] => EXPEDITION_WORDS.includes(status as (typeof EXPEDITION_WORDS)[number]);

function expeditionSteps(expedition: ExpeditionDetail, t: BoxT, f: BoxFormat): Array<JourneyStep & { sentence: string }> {
  const { status, timeline } = expedition;
  const rank = { pending: 0, picking: 1, packed: 2, shipped: 3 }[status] ?? 0;
  const step = (index: number, label: string, at: string | null, sentence: string): JourneyStep & { sentence: string } => ({
    label,
    sentence,
    at: at ? f.dayShortTime(at) : null,
    // The last step reached is where the expedition stands; a shipped one has nothing left to do.
    state: rank > index || (rank === index && status === "shipped") ? "done" : rank === index ? "current" : "upcoming",
  });
  return [
    { label: t("expeditionDetail.steps.created"), sentence: expedition.order ? t("expeditionDetail.steps.createdFromOrder") : t("expeditionDetail.steps.createdByWarehouse"), at: f.dayShortTime(timeline.createdAt), state: rank === 0 ? "current" : "done" },
    step(1, t("expeditionDetail.steps.picking"), timeline.pickingStartedAt, t("expeditionDetail.steps.pickingSentence")),
    step(2, t("expeditionDetail.steps.packed"), timeline.packedAt, t("expeditionDetail.steps.packedSentence")),
    step(3, t("expeditionDetail.steps.shipped"), timeline.shippedAt, t("expeditionDetail.steps.shippedSentence")),
  ];
}

function pickState(line: ExpeditionLine, t: BoxT) {
  if (line.picked >= line.requested) return <Badge tone="success" icon={Check}>{t("expeditionDetail.pick.done")}</Badge>;
  if (line.picked > 0) return <Badge tone="info">{t("expeditionDetail.pick.inProgress")}</Badge>;
  return <Badge tone="neutral">{t("expeditionDetail.pick.toPrepare")}</Badge>;
}

function expeditionColumnsOf(t: BoxT, f: BoxFormat): DataTableColumn<ExpeditionLine>[] {
  return [
  { id: "product", header: t("columns.product"), mobile: "title", cell: (row) => <ProductCell name={row.name} variant={row.variant} imageUrl={row.imageUrl} /> },
  { id: "sku", header: t("columns.sku"), mobile: "subtitle", cell: (row) => <span className="whitespace-nowrap tabular-nums">{row.sku ?? "—"}</span> },
  { id: "quantity", header: t("columns.quantity"), numeric: true, cell: (row) => <span className="whitespace-nowrap">{f.units(row.picked)} / {f.units(row.requested)}</span> },
  { id: "state", header: t("columns.pickStatus"), mobile: "badge", cell: (row) => pickState(row, t) },
  { id: "bin", header: t("columns.location"), className: "hidden @3xl:table-cell", cell: (row) => (row.bin ? <BinChip code={row.bin} /> : <span className="text-foreground-muted">—</span>), mobileCell: (row) => row.bin },
  ];
}

export function SuguBoxExpeditionDetail({ id }: { id: string }) {
  const t = useTranslations("vendorSugubox");
  const f = useBoxFormat();
  const { data, isError, error, refetch, isFetching, isPending } = useExpedition(id);
  const back = { label: t("expeditionDetail.back"), href: BOX.expeditions };

  if (isPending) {
    return (
      <BoxPage aria-busy>
        <DetailSkeleton />
      </BoxPage>
    );
  }
  if (isError || !data) {
    return (
      <BoxPage>
        <PageHeader title={t("expeditionDetail.title")} back={back} />
        {isNotFound(error) ? <NotFound title={t("expeditionDetail.notFound")} back={{ label: t("expeditionDetail.backTo"), href: BOX.expeditions }} /> : <PageFailure error={error} onRetry={() => refetch()} retrying={isFetching} />}
      </BoxPage>
    );
  }

  const status = suguBoxOutboundStatus.resolve(data.status);
  const steps = expeditionSteps(data, t, f);
  const cancelled = data.status === "cancelled";
  const orderHref = data.order ? `/vendor/orders/${data.order.id}` : null;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success(t("expeditionDetail.copied"));
    } catch {
      toast.error(t("expeditionDetail.copyFailed"));
    }
  };

  return (
    <BoxPage aria-busy={isFetching || undefined}>
      <PageHeader
        title={t("expeditionDetail.titleWith", { reference: data.reference })}
        back={back}
        titleAddon={<StatusBadge domain="suguBoxOutbound" code={data.status} />}
        description={t("expeditionDetail.description", { date: f.dayTime(data.createdAt), items: t("count.items", { count: data.unitsRequested }) })}
        secondaryActions={[
          { label: t("expeditionDetail.print"), icon: Printer, onSelect: () => window.print() },
          { label: t("expeditionDetail.copyLink"), icon: Link2, onSelect: copyLink },
        ]}
      />

      <Card className="flex flex-col gap-5 xl:flex-row xl:items-center">
        <div className="flex min-w-0 items-start gap-3 xl:max-w-md">
          <status.icon className="mt-0.5 size-7 shrink-0 text-foreground" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-section-title text-foreground">{status.known ? status.label : t("expeditionDetail.unknownStatus")}</h2>
            <p className="text-body text-foreground-muted">{hasWords(data.status) ? t(`expeditionDetail.words.${data.status}`) : t("expeditionDetail.words.unknown")}</p>
          </div>
        </div>
        {!cancelled && (
          <div className="min-w-0 flex-1">
            <Journey label={t("expeditionDetail.journey")} steps={steps} />
          </div>
        )}
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <DataTable
            caption={t("expeditionDetail.caption")}
            tableFrom="narrow"
            header={{
              title: <PanelTitleText icon={Box}>{t("expeditionDetail.itemsTitle", { count: f.units(data.items.length) })}</PanelTitleText>,
              actions: orderHref ? (
                <Button asChild variant="secondary" size="compact" icon={ShoppingCart}>
                  <Link href={orderHref}>{t("expeditionDetail.viewOrder")}</Link>
                </Button>
              ) : undefined,
            }}
            columns={expeditionColumnsOf(t, f)}
            rows={data.items}
            getRowId={(row) => row.id}
            empty={{ title: t("detail.noItems"), description: t("expeditionDetail.emptyDescription") }}
          />

          <Card className="flex flex-col gap-4">
            <PanelHeading icon={Truck}>{t("expeditionDetail.tracking")}</PanelHeading>
            <ol className="flex flex-col">
              {steps.map((step, index) => (
                <li key={step.label} className="relative flex gap-3 pb-5 last:pb-0">
                  {index < steps.length - 1 && <span aria-hidden="true" className={cn("absolute top-6 left-[11px] h-full w-0.5", step.state === "done" ? "bg-success-icon" : "bg-border")} />}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative z-[1] mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-pill border-2 bg-surface",
                      step.state === "done" && "border-success-icon bg-success-icon text-white",
                      step.state === "current" && !cancelled && "border-primary",
                      (step.state === "upcoming" || (cancelled && step.state !== "done")) && "border-border-strong",
                    )}
                  >
                    {step.state === "done" ? <Check className="size-3.5" /> : step.state === "current" && !cancelled ? <span className="size-2 rounded-pill bg-primary" /> : null}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4">
                    <div className="min-w-0">
                      <p className={cn("text-label", step.state === "upcoming" ? "text-foreground-muted" : "font-semibold text-foreground")}>{step.label}</p>
                      <p className="text-meta text-foreground-muted">{step.sentence}</p>
                    </div>
                    <p className="text-meta whitespace-nowrap text-foreground-muted">{step.at ?? (step.state === "done" ? "" : cancelled ? t("expeditionDetail.steps.cancelled") : t("expeditionDetail.steps.waiting"))}</p>
                  </div>
                </li>
              ))}
              {cancelled && (
                <li className="flex gap-3 pt-5">
                  <span aria-hidden="true" className="mt-0.5 size-6 shrink-0 rounded-pill border-2 border-border-strong bg-surface-subtle" />
                  <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4">
                    <div>
                      <p className="text-label font-semibold text-foreground">{t("expeditionDetail.steps.cancelled")}</p>
                      <p className="text-meta text-foreground-muted">{t("expeditionDetail.words.cancelled")}</p>
                    </div>
                    <p className="text-meta whitespace-nowrap text-foreground-muted">{data.timeline.cancelledAt ? f.dayShortTime(data.timeline.cancelledAt) : ""}</p>
                  </div>
                </li>
              )}
            </ol>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card className="flex flex-col gap-3">
            <PanelHeading
              icon={ShoppingCart}
              actions={
                orderHref ? (
                  <Button asChild variant="secondary" size="compact">
                    <Link href={orderHref}>{t("expeditionDetail.viewOrder")}</Link>
                  </Button>
                ) : undefined
              }
            >
              {t("expeditionDetail.order")}
            </PanelHeading>
            {data.order ? (
              <DescriptionList
                items={[
                  { label: t("expeditionDetail.orderNumber"), value: <Link href={orderHref!} className="font-medium text-primary tabular-nums underline-offset-4 hover:underline">{data.order.number}</Link> },
                  { label: t("expeditionDetail.date"), value: f.dayTime(data.order.placedAt) },
                  { label: t("expeditionDetail.customer"), value: data.order.customer ?? "—" },
                  { label: t("expeditionDetail.yourItems"), value: t("count.items", { count: data.unitsRequested }) },
                ]}
              />
            ) : (
              <p className="text-body text-foreground-muted">{t("expeditionDetail.noOrder")}</p>
            )}
          </Card>

          <Card className="flex flex-col gap-3">
            <PanelHeading icon={MapPin}>{t("expeditionDetail.destination")}</PanelHeading>
            {data.recipient ? (
              <p className="text-body text-foreground">
                <span className="block font-semibold">{data.recipient.name ?? t("expeditionDetail.recipient")}</span>
                {data.recipient.zone && <span className="block">{data.recipient.zone}</span>}
                {data.recipient.city && <span className="block">{data.recipient.city}</span>}
              </p>
            ) : (
              <p className="text-body text-foreground-muted">{t("expeditionDetail.noAddress")}</p>
            )}
          </Card>

          <Card className="flex flex-col gap-3">
            <PanelHeading icon={Warehouse}>{t("expeditionDetail.warehouse")}</PanelHeading>
            <DescriptionList
              items={[
                { label: t("expeditionDetail.preparedBy"), value: data.warehouse?.name ?? "—" },
                { label: t("expeditionDetail.code"), value: data.warehouse?.code ?? "—" },
                { label: t("expeditionDetail.packedOn"), value: data.packedAt ? f.dayTime(data.packedAt) : t("expeditionDetail.waiting") },
                { label: t("expeditionDetail.shippedOn"), value: data.shippedAt ? f.dayTime(data.shippedAt) : t("expeditionDetail.waiting") },
              ]}
            />
          </Card>
        </div>
      </div>
    </BoxPage>
  );
}
