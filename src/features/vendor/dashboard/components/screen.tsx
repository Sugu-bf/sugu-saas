"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Headset,
  Megaphone,
  MessageSquare,
  PackagePlus,
  Receipt,
  ShoppingBag,
  Store,
  Truck,
  type AppIcon,
} from "@/components/icons";
import { Badge, Button, Card, ErrorState, Skeleton, cn } from "@/design-system";
import { ProductThumb } from "@/features/vendor/catalog/components/product-bits";
import { DayChart } from "@/features/insights/charts";
import { PERIODS, type Compared, type PeriodKey } from "@/features/insights/contract";
import type { ReportRange } from "@/features/vendor/statistics/api";
import { ApiError } from "@/lib/http/api-error";
import { formatNumber } from "@/i18n/format";
import { env } from "@/lib/env";
import type { DashboardBoard } from "../contract";
import { useDashboardBoard } from "../hooks";
import {
  ROUTES,
  STEP_DEFINITIONS,
  boardState,
  chartDay,
  chartDayCompact,
  currentStep,
  formatFrancs,
  formatUnits,
  isQuietPeriod,
  orderPill,
  priorities,
  productsColumn,
  stockLeft,
  stockPill,
  storefrontUrl,
  timeAgo,
  type BoardState,
  type ChartMetric,
  type DashboardT,
  type PeriodName,
  type Priority,
  type PriorityKind,
} from "../model";
import { EmptyChartIllustration, StorefrontIllustration } from "./illustrations";
import { PeriodPicker } from "./period-picker";
import { ShareStoreButton } from "./share-store";

// `/vendor/dashboard` (V9.5): what happens in the store, what waits for the
// seller, and where to act. It follows its mock-up
// (docs/captures/references/v9.5-dashboard-vendeur-planche-2.png) on
// Foundation. Every figure is the server's; a link opens the page that
// counts the same thing.

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function describeDashboardFailure(error: unknown, t: DashboardT): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t("failure.offline");
    if (error.status === 422) return t("failure.invalidPeriod");
    if (error.status === 429) return t("failure.tooMany");
  }
  return t("failure.generic");
}

function DashboardPage({ children, ...props }: { children: ReactNode; "aria-busy"?: boolean }) {
  return (
    <div className="sugu-ui mx-auto flex w-full max-w-[96rem] flex-col gap-4 md:gap-5" {...props}>
      {children}
    </div>
  );
}

/** The period of the address: `?periode=30j`, or `?du=…&au=…`; 7 days by default. */
function usePeriod() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const from = params.get("du") ?? "";
  const to = params.get("au") ?? "";
  const custom = DAY.test(from) && DAY.test(to) && from <= to ? { from, to } : null;
  const preset: PeriodKey = (PERIODS as readonly string[]).includes(params.get("periode") ?? "") ? (params.get("periode") as PeriodKey) : "7j";
  const range: ReportRange = custom ?? { period: preset };
  return {
    custom,
    preset,
    name: (custom ? "custom" : preset) as PeriodName,
    range,
    choosePreset: (period: PeriodKey) => router.replace(period === "7j" ? pathname : `${pathname}?periode=${period}`, { scroll: false }),
    chooseRange: (chosen: { from: string; to: string }) => router.replace(`${pathname}?du=${chosen.from}&au=${chosen.to}`, { scroll: false }),
  };
}

export function DashboardScreen() {
  const t = useTranslations("vendor.dashboard");
  const period = usePeriod();
  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData } = useDashboardBoard(period.range);

  if (isPending) return <DashboardLoading />;

  if (isError || !data) {
    // No figure is shown when none was read: never a zero that is not one.
    return (
      <DashboardPage>
        <header>
          <h1 className="text-page-title text-foreground">{t("title")}</h1>
        </header>
        <Card>
          <ErrorState title={t("unavailable")} description={describeDashboardFailure(error, t)} onRetry={() => refetch()} retrying={isFetching} />
        </Card>
      </DashboardPage>
    );
  }

  const state = boardState(data);
  const shop = storefrontUrl(env.NEXT_PUBLIC_MARKETPLACE_URL, data.store);
  const tasks = priorities(data.tasks, t, undefined, data.stockWatch);
  const products = productsColumn(data);
  const picker = (
    <PeriodPicker value={period.custom ? null : period.preset} range={period.custom} onPreset={period.choosePreset} onRange={period.chooseRange} busy={isFetching} />
  );

  return (
    <DashboardPage aria-busy={isFetching}>
      <header className="flex flex-wrap items-start justify-between gap-3" data-state={state}>
        <div className="min-w-0">
          <h1 className="text-page-title text-foreground">
            {state === "new" ? (
              t("welcome")
            ) : (
              <>
                {data.store ? t("hello", { name: data.store.name }) : t("helloAnonymous")}{" "}
                <span aria-hidden="true">👋</span>
              </>
            )}
          </h1>
          <p className="mt-1 text-body text-foreground-muted">{state === "alerts" ? t("subtitles.alerts", { count: tasks.length }) : t(`subtitles.${state}`)}</p>
        </div>
        <div className="flex items-center gap-2 max-md:w-full">
          {state !== "new" && <div className="max-md:flex-1">{picker}</div>}
          <StorefrontButton href={shop} className={state === "new" ? undefined : "max-md:hidden"} />
        </div>
      </header>

      <div className={cn("flex flex-col gap-4 md:gap-5", isPlaceholderData && "opacity-60 transition-opacity")}>
        {(state !== "new" || tasks.length > 0) && <Priorities items={tasks} />}

        {state === "new" && <Onboarding board={data} shop={shop} />}

        <Kpis board={data} period={period} />

        {state === "new" ? <NoSalesYet /> : isQuietPeriod(data.kpis) ? <QuietPeriod period={period} shop={shop} storeName={data.store?.name ?? ""} /> : <SalesChart board={data} />}

        {state === "new" ? (
          <RecommendedActions shop={shop} />
        ) : (
          <div className={cn("grid gap-4", products ? "lg:grid-cols-3" : "lg:grid-cols-2")}>
            <RecentOrders orders={data.recentOrders} />
            {products === "alerts" && <StockAlerts items={data.stockWatch} />}
            {products === "top" && <TopProducts products={data.topProducts} />}
            <QuickActions shop={shop} />
          </div>
        )}
      </div>
    </DashboardPage>
  );
}

function StorefrontButton({ href, className }: { href: string | null; className?: string }) {
  const t = useTranslations("vendor.dashboard.storefront");
  if (!href) {
    return (
      <Button variant="outline" trailingIcon={ExternalLink} disabled title={t("pending")} className={className}>
        {t("view")}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" trailingIcon={ExternalLink} className={className}>
      <a href={href} target="_blank" rel="noreferrer">
        {t("view")}
        <span className="sr-only">{t("newTab")}</span>
      </a>
    </Button>
  );
}

// ── À faire maintenant ──────────────────────────────────────

const PRIORITY_ICONS: Record<PriorityKind, AppIcon> = { orders: ShoppingBag, stock: AlertTriangle, messages: MessageSquare, tickets: Headset };

function priorityIconClass(item: Priority): string {
  if (item.tone === "danger") return "text-danger-icon";
  if (item.kind === "messages") return "text-info-icon";
  if (item.kind === "tickets") return "text-danger-icon";
  if (item.kind === "stock") return "text-warning-icon";
  return "text-brand";
}

function Priorities({ items }: { items: Priority[] }) {
  const t = useTranslations("vendor.dashboard.priorities");
  return (
    <section aria-labelledby="dashboard-todo">
      <h2 id="dashboard-todo" className="sr-only">
        {t("heading")}
      </h2>
      {items.length === 0 ? (
        <p className="flex items-center gap-2 rounded-panel border border-border bg-surface px-4 py-3 text-body text-foreground-muted">
          <CheckCircle2 className="size-5 text-success-icon" aria-hidden="true" />
          {t("none")}
        </p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2 md:gap-3 xl:grid-cols-4">
          {items.map((item) => {
            const Icon = PRIORITY_ICONS[item.kind];
            return (
              <li key={item.kind} data-kind={item.kind} data-tone={item.tone}>
                <Link
                  href={item.href}
                  className={cn(
                    "group flex h-full rounded-panel border transition-colors",
                    "max-md:min-h-12 max-md:items-center max-md:gap-3 max-md:px-3 max-md:py-2.5",
                    "md:flex-col md:gap-2 md:p-4",
                    item.tone === "danger" ? "border-danger-border bg-danger-bg hover:border-danger-icon" : "border-[#fde0cf] bg-brand-subtle hover:border-brand",
                  )}
                >
                  <Icon className={cn("size-5 shrink-0", priorityIconClass(item))} aria-hidden="true" />
                  <span className="min-w-0 flex-1 text-label font-semibold text-foreground md:text-body">{item.title}</span>
                  <span className={cn("text-meta font-medium group-hover:underline max-md:sr-only", item.tone === "danger" ? "text-danger-fg" : "text-primary-hover")}>{item.action}</span>
                  <ChevronRight className="size-4 shrink-0 text-foreground-muted md:hidden" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ── Key figures ─────────────────────────────────────────────

/**
 * How the figure compares with the period before, in words: "contre 13 la
 * semaine d'avant". The rate comes with it, except when nothing was sold:
 * −100 % says less than the figure it comes from.
 */
function Trend({ figure, period, format }: { figure: Compared; period: PeriodName; format: (value: number) => string }) {
  const t = useTranslations("vendor.dashboard.trend");
  if (figure.change === null) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {figure.value > 0 && <TrendChip figure={figure} />}
      <span className="text-meta text-foreground-muted tabular-nums">{t(`against.${period}`, { previous: format(figure.previous) })}</span>
    </span>
  );
}

function TrendChip({ figure }: { figure: Compared }) {
  const t = useTranslations("vendor.dashboard.trend");
  const locale = useLocale();
  // No rate when the period before was empty: +100 % of nothing says nothing.
  if (figure.change === null) return null;
  const up = figure.change > 0;
  const flat = figure.change === 0;
  const rate = formatNumber(Math.abs(figure.change), { locale }, { maximumFractionDigits: 1 });
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-0.5 rounded-pill px-1.5 text-meta font-semibold tabular-nums",
        flat ? "bg-neutral-bg text-neutral-fg" : up ? "bg-success-bg text-success-fg" : "bg-danger-bg text-danger-fg",
      )}
    >
      {/* No arrow: phones draw the arrow characters as emoji. The sign and the colour say the direction. */}
      <span className="sr-only">{flat ? t("stable") : up ? t("up") : t("down")} </span>
      {flat ? "0" : `${up ? "+" : "−"}${rate}`} %
    </span>
  );
}

function Kpi({ href, value, label, trend, badge }: { href: string; value: string; label: string; trend?: ReactNode; badge?: number }) {
  const locale = useLocale();
  return (
    <Link href={href} className="group relative flex min-w-0 flex-col gap-1 rounded-panel border border-border bg-surface p-3 transition-colors hover:border-border-strong md:p-4">
      <span className="text-kpi text-foreground tabular-nums">{value}</span>
      <span className="text-label text-foreground-muted group-hover:text-foreground">{label}</span>
      {trend}
      {badge !== undefined && badge > 0 && (
        <span className="absolute top-3 right-3 inline-flex size-6 items-center justify-center rounded-control bg-brand text-meta font-semibold text-white tabular-nums" aria-hidden="true">
          {formatUnits(badge, locale)}
        </span>
      )}
    </Link>
  );
}

function statisticsHref(period: ReturnType<typeof usePeriod>): string {
  if (period.custom) return `${ROUTES.statistics}?du=${period.custom.from}&au=${period.custom.to}`;
  return `${ROUTES.statistics}?periode=${period.preset}`;
}

function Kpis({ board, period }: { board: DashboardBoard; period: ReturnType<typeof usePeriod> }) {
  const { kpis } = board;
  const t = useTranslations("vendor.dashboard.kpis");
  const locale = useLocale();
  const francs = (value: number) => formatFrancs(value, locale);
  const units = (value: number) => formatUnits(value, locale);
  return (
    <section aria-label={t("label")} className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
      <Kpi href={statisticsHref(period)} value={formatFrancs(kpis.revenue.value, locale)} label={t("revenue")} trend={<Trend figure={kpis.revenue} period={period.name} format={francs} />} />
      <Kpi href={ROUTES.orders} value={formatUnits(kpis.orders.value, locale)} label={t("orders")} trend={<Trend figure={kpis.orders} period={period.name} format={units} />} />
      <Kpi href={statisticsHref(period)} value={formatUnits(kpis.unitsSold.value, locale)} label={t("units")} trend={<Trend figure={kpis.unitsSold} period={period.name} format={units} />} />
      <Kpi href={ROUTES.ordersToPrepare} value={formatUnits(kpis.toPrepare, locale)} label={t("toPrepare")} badge={kpis.toPrepare} />
    </section>
  );
}

// ── Sales ───────────────────────────────────────────────────

function Panel({ title, action, children, className, id }: { title: string; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <Card className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-section-title text-foreground">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

/** The chart follows the period chosen at the top of the page: it has no period of its own. */
function SalesChart({ board }: { board: DashboardBoard }) {
  const t = useTranslations("vendor.dashboard.chart");
  const locale = useLocale();
  const [chosen, setMetric] = useState<ChartMetric | null>(null);
  // Orders came in but none is delivered yet: they are what there is to draw.
  const metric = chosen ?? (board.kpis.revenue.value === 0 ? "orders" : "revenue");
  const days = board.period.days;
  const figure = board.kpis[metric];
  const falling = figure.change !== null && figure.change < 0;
  const name = metric === "revenue" ? t("revenue") : t("orders");
  const total = metric === "revenue" ? formatFrancs(board.kpis.revenue.value, locale) : formatUnits(board.kpis.orders.value, locale);
  const francs = (value: number) => formatFrancs(value, locale);
  const units = (value: number) => formatUnits(value, locale);

  return (
    <Panel
      title={t("title")}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="dashboard-metric">
            {t("metricLabel")}
          </label>
          <select
            id="dashboard-metric"
            value={metric}
            onChange={(event) => setMetric(event.target.value as ChartMetric)}
            className="h-control-sm rounded-pill border border-border-strong bg-surface pr-8 pl-3 text-label text-foreground"
          >
            <option value="revenue">{t("revenue")}</option>
            <option value="orders">{t("orders")}</option>
          </select>
        </div>
      }
    >
      <DayChart
        form="line"
        tone={falling ? "danger" : "brand"}
        label={t("perDay", { name })}
        summary={t("summary", { name, from: board.period.from, to: board.period.to, total })}
        formatTick={units}
        formatDay={(day) => chartDay(day, days, locale)}
        formatDayCompact={(day) => chartDayCompact(day, days, locale)}
        points={board.series.map((day) => ({
          date: day.date,
          value: metric === "revenue" ? day.revenue : day.orders,
          readout:
            metric === "revenue"
              ? [
                  { label: t("revenue"), value: francs(day.revenue) },
                  { label: t("orders"), value: units(day.orders) },
                ]
              : [
                  { label: t("orders"), value: units(day.orders) },
                  { label: t("revenue"), value: francs(day.revenue) },
                ],
        }))}
      />
      <p className="text-meta text-foreground-muted">{t("note")}</p>
    </Panel>
  );
}

/** Nothing sold over the period: one sentence and one gesture, not a flat line on a third of the screen. */
function QuietPeriod({ period, shop, storeName }: { period: ReturnType<typeof usePeriod>; shop: string | null; storeName: string }) {
  const t = useTranslations("vendor.dashboard.quiet");
  return (
    <Card className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-section-title text-foreground">{t(`title.${period.name}`)}</h2>
        <p className="mt-0.5 text-body text-foreground-muted">{shop ? t("share") : t("pending")}</p>
      </div>
      {shop && <ShareStoreButton url={shop} name={storeName} />}
    </Card>
  );
}

function NoSalesYet() {
  const t = useTranslations("vendor.dashboard.noSales");
  return (
    <Card className="flex flex-col items-center gap-4 py-8 text-center sm:flex-row sm:justify-center sm:gap-8 sm:text-left">
      <EmptyChartIllustration className="h-24 w-36 shrink-0" />
      <div className="max-w-sm">
        <h2 className="text-section-title text-foreground">{t("title")}</h2>
        <p className="mt-1 text-body text-foreground-muted">{t("description")}</p>
      </div>
    </Card>
  );
}

// ── Lists ───────────────────────────────────────────────────

function SeeAll({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-label font-medium whitespace-nowrap text-primary underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

function RecentOrders({ orders }: { orders: DashboardBoard["recentOrders"] }) {
  const t = useTranslations("vendor.dashboard");
  const locale = useLocale();
  return (
    <Panel title={t("recent.title")} action={<SeeAll href={ROUTES.orders}>{t("recent.seeAll")}</SeeAll>}>
      {orders.length === 0 ? (
        <p className="text-body text-foreground-muted">{t("recent.empty")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {orders.map((order) => {
            const pill = orderPill(order.status, t);
            return (
              <li key={order.id}>
                <Link href={ROUTES.order(order.id)} className="group flex items-center gap-3 py-2.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-pill border border-border bg-surface-subtle text-foreground-muted">
                    <Receipt className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label font-semibold text-foreground group-hover:underline">#{order.number}</span>
                    <span className="flex gap-1 text-meta text-foreground-muted">
                      <span className="truncate">{order.customer ?? t("recent.customer")}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">{timeAgo(order.createdAt, t, locale)}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-label font-semibold text-foreground tabular-nums">{formatFrancs(order.amount, locale)}</span>
                    <Badge tone={pill.tone}>{pill.label}</Badge>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function TopProducts({ products }: { products: DashboardBoard["topProducts"] }) {
  const t = useTranslations("vendor.dashboard.top");
  const locale = useLocale();
  return (
    <Panel title={t("title")} action={<SeeAll href={ROUTES.statistics}>{t("seeAll")}</SeeAll>}>
      {products.length === 0 ? (
        <p className="text-body text-foreground-muted">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {products.map((product, index) => {
            const line = (
              <>
                <ProductThumb src={product.image} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-label font-semibold text-foreground group-hover:underline">{product.name}</span>
                  <span className="block text-meta text-foreground-muted tabular-nums">
                    {t("sales", { count: product.quantity })}
                  </span>
                </span>
                <span className="text-label font-semibold whitespace-nowrap text-foreground tabular-nums">{formatFrancs(product.revenue, locale)}</span>
              </>
            );
            return (
              <li key={product.productId ?? `${product.name}-${index}`}>
                {product.productId ? (
                  <Link href={ROUTES.product(product.productId)} className="group flex items-center gap-3 py-2.5">
                    {line}
                  </Link>
                ) : (
                  <span className="flex items-center gap-3 py-2.5">{line}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function StockAlerts({ items }: { items: DashboardBoard["stockWatch"] }) {
  const t = useTranslations("vendor.dashboard");
  return (
    <Panel title={t("stockAlerts.title")} action={<SeeAll href={ROUTES.outOfStock}>{t("stockAlerts.seeStock")}</SeeAll>}>
      <ul className="flex flex-col divide-y divide-border">
        {items.map((item) => {
          const pill = stockPill(item, t);
          return (
            <li key={item.productId}>
              <Link href={ROUTES.product(item.productId)} className="group flex items-center gap-3 py-2.5">
                <ProductThumb src={item.image} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-label font-semibold text-foreground group-hover:underline">{item.name}</span>
                  <Badge tone={pill.tone} className="mt-1">
                    {pill.label}
                  </Badge>
                </span>
                <span className={cn("text-meta whitespace-nowrap tabular-nums md:sr-only", item.stock <= 0 ? "font-semibold text-danger-fg" : "text-foreground-muted")}>{stockLeft(item.stock, t)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// ── Actions ─────────────────────────────────────────────────

function ActionRow({ href, icon: Icon, label, external = false }: { href: string | null; icon: AppIcon; label: string; external?: boolean }) {
  const t = useTranslations("vendor.dashboard.storefront");
  const content = (
    <>
      <Icon className="size-4 shrink-0 text-info-icon" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {external && <ExternalLink className="size-3.5 shrink-0 text-foreground-muted" aria-hidden="true" />}
    </>
  );
  const shape = "flex min-h-10 items-center gap-3 rounded-control border border-border px-3 text-label font-medium text-foreground";
  if (!href) {
    return (
      <span className={cn(shape, "cursor-not-allowed text-foreground-muted")} title={t("pending")}>
        {content}
      </span>
    );
  }
  if (external) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cn(shape, "transition-colors hover:border-border-strong hover:bg-surface-subtle")}>
        {content}
        <span className="sr-only">{t("newTab")}</span>
      </a>
    );
  }
  return (
    <Link href={href} className={cn(shape, "transition-colors hover:border-border-strong hover:bg-surface-subtle")}>
      {content}
    </Link>
  );
}

/** What starts something in one click; the pages themselves are in the menu. */
function QuickActions({ shop }: { shop: string | null }) {
  const t = useTranslations("vendor.dashboard.quick");
  return (
    <Panel title={t("title")}>
      <ul className="flex flex-col gap-2">
        <li><ActionRow href={ROUTES.newProduct} icon={PackagePlus} label={t("addProduct")} /></li>
        <li><ActionRow href={ROUTES.newSale} icon={ClipboardList} label={t("newSale")} /></li>
        <li><ActionRow href={ROUTES.promotions} icon={Megaphone} label={t("promotion")} /></li>
        {/* The header of a phone has no room for this link. */}
        <li className="md:hidden"><ActionRow href={shop} icon={Store} label={t("publicStore")} external /></li>
      </ul>
    </Panel>
  );
}

function RecommendedActions({ shop }: { shop: string | null }) {
  const t = useTranslations("vendor.dashboard.recommended");
  return (
    <Panel title={t("title")}>
      <ul className="grid gap-2 sm:grid-cols-2">
        <li><ActionRow href={ROUTES.newProduct} icon={PackagePlus} label={t("addProduct")} /></li>
        <li><ActionRow href="/vendor/settings?section=delivery" icon={Truck} label={t("delivery")} /></li>
        <li><ActionRow href={shop} icon={Store} label={t("store")} external /></li>
        <li><ActionRow href={ROUTES.marketing} icon={Megaphone} label={t("marketing")} /></li>
      </ul>
    </Panel>
  );
}

// ── First steps ─────────────────────────────────────────────

function Onboarding({ board, shop }: { board: DashboardBoard; shop: string | null }) {
  const t = useTranslations("vendor.dashboard");
  const { steps, completed, total } = board.onboarding;
  const now = currentStep(steps);
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <Card className="flex gap-6 md:p-5">
      <div className="min-w-0 flex-1">
        <h2 className="text-section-title text-foreground">{t("onboarding.title")}</h2>
        <p className="mt-0.5 text-meta text-foreground-muted">{t("onboarding.progress", { completed, total })}</p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-pill bg-surface-subtle" role="progressbar" aria-label={t("onboarding.progressLabel")} aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed}>
          <span className="block h-full rounded-pill bg-brand" style={{ width: `${percent}%` }} />
        </div>
        <ol className="mt-4 flex flex-col gap-2">
          {steps.map((step, index) => {
            const current = step.key === now;
            const definition = step.key === "publish" ? null : STEP_DEFINITIONS[step.key];
            const label = t(`onboarding.steps.${step.key}.label`);
            return (
              <li key={step.key} data-step={step.key} data-done={step.done || undefined} className="flex min-h-11 items-center gap-3">
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-pill text-label font-semibold",
                    step.done ? "bg-success-icon text-white" : current ? "bg-brand text-white" : "border border-border-strong text-foreground-muted",
                  )}
                  aria-hidden="true"
                >
                  {step.done ? <Check className="size-4" /> : index + 1}
                </span>
                <span className={cn("min-w-0 flex-1 text-label", step.done ? "text-foreground-muted" : "text-foreground")}>
                  {label}
                  {step.done && <span className="sr-only">{t("onboarding.done")}</span>}
                </span>
                {step.key === "publish" ? (
                  shop ? (
                    <Button asChild size="compact" variant={current ? "primary" : "outline"}>
                      <a href={shop} target="_blank" rel="noreferrer">
                        {t("storefront.view")}
                        <span className="sr-only">{t("storefront.newTab")}</span>
                      </a>
                    </Button>
                  ) : (
                    <Badge tone="neutral">{t("onboarding.validating")}</Badge>
                  )
                ) : (
                  !step.done &&
                  definition && (
                    <Button asChild size="compact" variant={current ? "primary" : "outline"}>
                      <Link href={definition.href}>{t(`onboarding.steps.${step.key as "profile"}.action`)}</Link>
                    </Button>
                  )
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <StorefrontIllustration className="hidden h-36 w-44 shrink-0 self-center md:block" />
    </Card>
  );
}

// ── Loading ─────────────────────────────────────────────────

export function DashboardLoading() {
  const t = useTranslations("vendor.dashboard");
  return (
    <DashboardPage aria-busy>
      <span className="sr-only" role="status">
        {t("loading")}
      </span>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-9 w-40 rounded-pill max-md:hidden" />
      </div>
      <div className="grid gap-2 md:grid-cols-4 md:gap-3">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-12 rounded-panel md:h-28" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-24 rounded-panel" />
        ))}
      </div>
      <Skeleton className="h-72 w-full rounded-panel" />
      <div className="grid gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-80 rounded-panel" />
        ))}
      </div>
    </DashboardPage>
  );
}

export type { BoardState };
