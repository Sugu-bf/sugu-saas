"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { BarChart3, ChartNoAxesCombined, ShoppingBag, ShoppingCart, UserPlus, Wallet } from "@/components/icons";
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, useFormatFrancs, useMoneyParts } from "@/design-system";
import { ProductThumb } from "@/features/vendor/catalog/components/product-bits";
import { Amount, Figure, KpiGrid } from "@/features/vendor/clients/components/bits";
import { Panel, PeriodControl, RankedBar, Trend } from "@/features/insights/bits";
import { DayChart, RANKED_SHADES, ShareRing, periodLabel } from "@/features/insights/charts";
import { PERIODS, type PeriodKey } from "@/features/insights/contract";
import { formatNumber } from "@/i18n/format";
import { ApiError } from "@/lib/http/api-error";
import type { ReportRange } from "../api";
import { useSalesReport } from "../hooks";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

type StatisticsT = ReturnType<typeof useTranslations<"vendor.statistics">>;

function describeFailure(error: unknown, t: StatisticsT): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t("failure.offline");
    if (error.status === 422) return t("failure.invalidPeriod");
    if (error.status === 429) return t("failure.tooMany");
  }
  return t("failure.generic");
}

function StatisticsPage({ children, ...props }: { children: React.ReactNode; "aria-busy"?: boolean }) {
  return (
    <div className="sugu-ui mx-auto flex w-full max-w-[96rem] flex-col gap-4" {...props}>
      {children}
    </div>
  );
}

/**
 * `/vendor/statistics`: the sales of the store over the period of the
 * address (`?periode=7j`, or `?du=…&au=…`). Every figure is the server's,
 * for that period; a figure it does not measure is not shown.
 */
export function StatisticsScreen() {
  const t = useTranslations("vendor.statistics");
  const locale = useLocale();
  const units = (value: number) => formatNumber(value, { locale });
  // Amounts in the display currency of the account (FCFA, or the indicative equivalent).
  const francs = useFormatFrancs();
  const moneyParts = useMoneyParts();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const from = params.get("du") ?? "";
  const to = params.get("au") ?? "";
  const custom = DAY.test(from) && DAY.test(to) && from <= to ? { from, to } : null;
  const preset: PeriodKey = (PERIODS as readonly string[]).includes(params.get("periode") ?? "") ? (params.get("periode") as PeriodKey) : "30j";
  const range: ReportRange = custom ?? { period: preset };

  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData } = useSalesReport(range);

  const control = (
    <PeriodControl
      value={custom ? null : preset}
      range={custom}
      busy={isFetching}
      onPreset={(period) => router.replace(period === "30j" ? pathname : `${pathname}?periode=${period}`, { scroll: false })}
      onRange={(chosen) => router.replace(`${pathname}?du=${chosen.from}&au=${chosen.to}`, { scroll: false })}
    />
  );

  // The header keeps the period beside the title on a wide screen; on a phone it comes under it.
  const header = (
    <>
      <PageHeader title={t("title")} description={t("description")} meta={control} />
      <div className="md:hidden">{control}</div>
    </>
  );

  if (isPending) {
    return (
      <StatisticsPage aria-busy>
        {header}
        <KpiGrid label={t("kpisLabel")}>
          {[t("orders"), t("revenue"), t("newCustomers"), t("averageBasket")].map((label) => (
            <Figure key={label} icon={BarChart3} label={label} value={undefined} loading />
          ))}
        </KpiGrid>
        <Skeleton className="h-72 w-full rounded-panel" />
        <span className="sr-only" role="status">
          {t("loading")}
        </span>
      </StatisticsPage>
    );
  }

  if (isError || !data) {
    return (
      <StatisticsPage>
        {header}
        <Card>
          <ErrorState title={t("unavailable")} description={describeFailure(error, t)} onRetry={() => refetch()} retrying={isFetching} />
        </Card>
      </StatisticsPage>
    );
  }

  const { period, kpis, series, topProducts, categories, cities } = data;
  const span = periodLabel(period.from, period.to, locale);
  const before = periodLabel(period.previousFrom, period.previousTo, locale);
  const nothing = kpis.orders.value === 0 && kpis.canceledOrders === 0;
  const topRevenue = Math.max(1, ...topProducts.map((product) => product.revenue));

  return (
    // While another period loads, the figures on screen are the previous one's: dimmed, never blank.
    <StatisticsPage aria-busy={isFetching}>
      {header}

      <p className="text-label text-foreground-muted" data-period={period.key}>
        {t.rich("periodLine", { span, before, days: period.days, strong: (chunks) => <span className="font-medium text-foreground">{chunks}</span> })}
      </p>

      <div className={isPlaceholderData ? "flex flex-col gap-4 opacity-60 transition-opacity" : "flex flex-col gap-4"}>
        <KpiGrid label={t("kpisLabel")}>
          <Figure icon={ShoppingCart} label={t("orders")} value={units(kpis.orders.value)} trend={<Trend figure={kpis.orders} before={units(kpis.orders.previous)} />} />
          <Figure icon={ChartNoAxesCombined} label={t("revenue")} value={<Amount francs={kpis.revenue.value} />} trend={<Trend figure={kpis.revenue} before={francs(kpis.revenue.previous)} />} />
          <Figure icon={UserPlus} label={t("newCustomers")} value={units(kpis.newCustomers.value)} trend={<Trend figure={kpis.newCustomers} before={units(kpis.newCustomers.previous)} />} />
          <Figure icon={ShoppingBag} label={t("averageBasket")} value={kpis.deliveredOrders > 0 ? <Amount francs={kpis.averageBasket.value} /> : "—"} trend={<Trend figure={kpis.averageBasket} before={francs(kpis.averageBasket.previous)} />} />
        </KpiGrid>

        <p className="text-meta text-foreground-muted">
          {t("note", { delivered: units(kpis.deliveredOrders) })}
          {kpis.inProgressAmount > 0 && <> {t("inProgress", { amount: francs(kpis.inProgressAmount) })}</>}
          {kpis.canceledOrders > 0 && <> {t("canceled", { count: kpis.canceledOrders })}</>}
          {kpis.returningCustomers > 0 && <> {t("returning", { count: kpis.returningCustomers })}</>}
        </p>

        {nothing ? (
          <Card>
            <EmptyState icon={Wallet} title={t("empty.title")} description={t("empty.description")} />
          </Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)]">
            <Panel title={t("sales.title")} hint={t("sales.hint", { span })} className="xl:col-span-1">
              <DayChart
                form="area"
                label={t("sales.chartLabel", { span })}
                summary={t("sales.summary", { span, revenue: francs(kpis.revenue.value), orders: kpis.orders.value })}
                points={series.map((day) => ({
                  date: day.date,
                  value: day.revenue,
                  readout: [
                    { label: t("revenue"), value: francs(day.revenue) },
                    { label: t("orders"), value: units(day.orders) },
                  ],
                }))}
              />
            </Panel>

            <Panel title={t("categories.title")} hint={t("categories.hint")}>
              {categories.length === 0 ? (
                <p className="text-body text-foreground-muted">{t("categories.empty")}</p>
              ) : (
                <ShareRing
                  caption={t("categories.caption", { list: categories.map((category) => t("categories.item", { name: category.name, percent: units(category.percent) })).join(", ") })}
                  center={(() => { const parts = moneyParts(kpis.revenue.value); return { value: parts.value, label: parts.unit ?? "" }; })()}
                  shares={categories.map((category, index) => ({
                    key: category.name,
                    label: category.name,
                    value: category.revenue,
                    percent: category.percent,
                    detail: francs(category.revenue),
                    ...RANKED_SHADES[Math.min(index, RANKED_SHADES.length - 1)],
                  }))}
                />
              )}
            </Panel>

            <Panel
              title={t("top.title")}
              hint={t("top.hint")}
              action={
                <Link href="/vendor/products" className="inline-flex min-h-6 items-center text-label font-medium whitespace-nowrap text-primary underline-offset-4 hover:underline">
                  {t("top.seeAll")}
                </Link>
              }
            >
              {topProducts.length === 0 ? (
                <p className="text-body text-foreground-muted">{t("top.empty")}</p>
              ) : (
                <ol className="flex flex-col divide-y divide-border">
                  {topProducts.map((product, index) => {
                    const line = (
                      <>
                        <ProductThumb src={product.image} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-foreground group-hover:underline">{product.name}</span>
                          <span className="block truncate text-meta text-foreground-muted tabular-nums">{[product.sku, francs(product.revenue)].filter(Boolean).join(" · ")}</span>
                        </span>
                        <span className="text-label whitespace-nowrap text-foreground-muted tabular-nums">
                          {t.rich("top.sales", { count: product.quantity, strong: (chunks) => <span className="font-semibold text-foreground">{chunks}</span> })}
                        </span>
                      </>
                    );
                    return (
                      <li key={product.productId ?? `${product.name}-${index}`} data-share={Math.round((product.revenue / topRevenue) * 100)}>
                        {product.productId ? (
                          <Link href={`/vendor/products/${product.productId}`} className="group flex items-center gap-3 py-2.5 outline-offset-2">
                            {line}
                          </Link>
                        ) : (
                          // A product that was removed since keeps its sales, without a sheet to open.
                          <span className="flex items-center gap-3 py-2.5">{line}</span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </Panel>
          </div>
        )}

        {cities.length > 0 && (
          <Panel title={t("cities.title")} hint={t("cities.hint")}>
            <ul className="grid gap-x-8 gap-y-3 md:grid-cols-2">
              {cities.map((city) => (
                <RankedBar key={city.city} label={city.city} value={t("cities.value", { orders: city.orders, percent: units(city.percent) })} share={city.percent} />
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </StatisticsPage>
  );
}

/** What the page shows before its screen has read the address. */
export function StatisticsLoading() {
  return (
    <div className="sugu-ui mx-auto flex w-full max-w-[96rem] flex-col gap-4" aria-busy="true">
      <Skeleton className="h-9 w-64 max-w-full" />
      <Skeleton className="h-24 w-full rounded-panel" />
      <Skeleton className="h-72 w-full rounded-panel" />
    </div>
  );
}
