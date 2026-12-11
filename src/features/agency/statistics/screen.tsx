"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { CircleCheckBig, CircleX, Clock, Hourglass, Truck } from "@/components/icons";
import { Avatar, Card, EmptyState, ErrorState, PageHeader, Skeleton } from "@/design-system";
import { useAgencyStats } from "@/features/agency/hooks";
import { AgencyPage } from "@/features/agency/components/page";
import { Figure } from "@/features/vendor/clients/components/bits";
import { Panel, PeriodControl, RankedBar, Trend } from "@/features/insights/bits";
import { DayChart, ShareRing, periodLabel } from "@/features/insights/charts";
import type { PeriodKey } from "@/features/insights/contract";
import { formatNumber } from "@/i18n/format";
import { ApiError } from "@/lib/http/api-error";

type Translate = ReturnType<typeof useTranslations<"agency.statistics">>;

/** The state of a delivery, in the words and colours of its status: colour never says it alone. */
const STATE: Record<string, { label: "delivered" | "inProgress" | "pending" | "failed"; stroke: string; dot: string }> = {
  delivered: { label: "delivered", stroke: "stroke-success-icon", dot: "bg-success-icon" },
  in_progress: { label: "inProgress", stroke: "stroke-info-icon", dot: "bg-info-icon" },
  pending: { label: "pending", stroke: "stroke-warning-icon", dot: "bg-warning-icon" },
  failed: { label: "failed", stroke: "stroke-danger-icon", dot: "bg-danger-icon" },
};

/** "2 h 35", "45 min". */
function duration(minutes: number, t: Translate): string {
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? t("durationHours", { hours, minutes: String(minutes % 60).padStart(2, "0") }) : t("durationMinutes", { minutes });
}

function describeFailure(error: unknown, t: Translate): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t("failures.network");
    if (error.status === 403) return t("failures.forbidden");
    if (error.status === 429) return t("failures.throttled");
  }
  return t("failures.other");
}

/**
 * `/agency/statistics`: what the agency delivered over 7, 30 or 90 days.
 * Choosing a period asks the server again (`useAgencyStats(period)`); the
 * figures of the previous one stay on screen, dimmed, meanwhile.
 */
export function AgencyStatisticsScreen() {
  const t = useTranslations("agency.statistics");
  const locale = useLocale();
  const units = (value: number) => formatNumber(value, { locale }, { maximumFractionDigits: 1 });
  const deliveries = (count: number) => t("deliveries", { count, formatted: units(count) });
  const stateLabel = (key: string) => (STATE[key] ? t(`states.${STATE[key].label}`) : key);
  const [period, setPeriod] = useState<PeriodKey>("30j");
  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData } = useAgencyStats(period);

  const control = <PeriodControl value={period} onPreset={setPeriod} busy={isFetching} />;
  const header = (
    <>
      <PageHeader title={t("title")} description={t("description")} meta={control} />
      <div className="md:hidden">{control}</div>
    </>
  );

  if (isPending) {
    return (
      <AgencyPage aria-busy>
        {header}
        <Figures>
          {[t("kpis.created"), t("kpis.delivered"), t("kpis.inProgress"), t("kpis.failed")].map((label) => (
            <Figure key={label} icon={Truck} label={label} value={undefined} loading />
          ))}
        </Figures>
        <Skeleton className="h-72 w-full rounded-panel" />
        <span className="sr-only" role="status">
          {t("loading")}
        </span>
      </AgencyPage>
    );
  }

  if (isError || !data) {
    return (
      <AgencyPage>
        {header}
        <Card>
          <ErrorState title={t("unavailable")} description={describeFailure(error, t)} onRetry={() => refetch()} retrying={isFetching} />
        </Card>
      </AgencyPage>
    );
  }

  const { kpis, series, statuses, couriers, failureReasons } = data;
  const span = periodLabel(data.period.from, data.period.to);
  const before = periodLabel(data.period.previousFrom, data.period.previousTo);
  const created = kpis.created.value;
  const topCourier = Math.max(1, ...couriers.map((courier) => courier.deliveries));

  return (
    <AgencyPage aria-busy={isFetching}>
      {header}

      <p className="text-label text-foreground-muted" data-period={data.period.key}>
        {t.rich("period", { days: data.period.days, span, before, range: (chunks) => <span className="font-medium text-foreground">{chunks}</span> })}
      </p>

      <div className={isPlaceholderData ? "flex flex-col gap-4 opacity-60 transition-opacity" : "flex flex-col gap-4"}>
        <Figures>
          <Figure icon={Truck} label={t("kpis.created")} value={units(created)} trend={<Trend figure={kpis.created} before={units(kpis.created.previous)} />} />
          <Figure icon={CircleCheckBig} label={t("kpis.delivered")} value={units(kpis.delivered.value)} trend={<Trend figure={kpis.delivered} before={units(kpis.delivered.previous)} />} />
          <Figure icon={Clock} label={t("kpis.inProgress")} value={units(kpis.inProgress)} trend={kpis.pending > 0 ? t("kpis.pending", { count: units(kpis.pending) }) : t("kpis.nonePending")} />
          <Figure icon={CircleX} label={t("kpis.failed")} value={units(kpis.failed.value)} trend={<Trend figure={kpis.failed} before={units(kpis.failed.previous)} lowerIsBetter />} />
        </Figures>

        <p className="text-meta text-foreground-muted">
          {t("note.scope")}{" "}
          {kpis.successRate !== null ? <>{t("note.successRate", { rate: units(kpis.successRate) })} </> : <>{t("note.noSuccessRate")} </>}
          {kpis.averageMinutes !== null && <>{t("note.averageTime", { duration: duration(kpis.averageMinutes, t), deliveries: deliveries(kpis.timedDeliveries) })}</>}
        </p>

        {created === 0 ? (
          <Card>
            <EmptyState icon={Truck} title={t("emptyTitle")} description={t("emptyDescription")} />
          </Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)]">
            <Panel title={t("perDay.title")} hint={t("perDay.hint", { span })}>
              <DayChart
                form="bars"
                formatTick={units}
                label={t("perDay.label", { span })}
                summary={t("perDay.summary", { span, created: deliveries(created), delivered: units(kpis.delivered.value), failed: units(kpis.failed.value) })}
                points={series.map((day) => ({
                  date: day.date,
                  value: day.created,
                  readout: [
                    { label: t("perDay.created"), value: units(day.created) },
                    { label: t("perDay.delivered"), value: units(day.delivered) },
                    { label: t("perDay.failed"), value: units(day.failed) },
                  ],
                }))}
              />
            </Panel>

            <Panel title={t("byStatus.title")} hint={t("byStatus.hint")}>
              <ShareRing
                caption={t("byStatus.caption", { list: statuses.map((status) => t("byStatus.share", { label: stateLabel(status.key), percent: units(status.percent) })).join(", ") })}
                center={{ value: units(created), label: new Intl.PluralRules(locale).select(created) === "one" ? t("byStatus.centerOne") : t("byStatus.centerMany") }}
                shares={statuses.map((status) => ({
                  key: status.key,
                  label: stateLabel(status.key),
                  value: status.count,
                  percent: status.percent,
                  detail: units(status.count),
                  stroke: STATE[status.key]?.stroke ?? "stroke-neutral-icon",
                  dot: STATE[status.key]?.dot ?? "bg-neutral-icon",
                }))}
              />
            </Panel>

            <Panel
              title={t("couriers.title")}
              hint={t("couriers.hint")}
              action={
                <Link href="/agency/drivers" className="inline-flex min-h-6 items-center text-label font-medium whitespace-nowrap text-primary underline-offset-4 hover:underline">
                  {t("couriers.seeAll")}
                </Link>
              }
            >
              {couriers.length === 0 ? (
                <p className="text-body text-foreground-muted">{t("couriers.empty")}</p>
              ) : (
                <ol className="flex flex-col divide-y divide-border">
                  {couriers.map((courier) => (
                    <li key={courier.id} data-share={Math.round((courier.deliveries / topCourier) * 100)}>
                      <Link href={`/agency/drivers/${courier.id}`} className="group flex items-center gap-3 py-2.5 outline-offset-2">
                        <Avatar name={courier.name} size="md" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-foreground group-hover:underline">{courier.name}</span>
                          <span className="block truncate text-meta text-foreground-muted tabular-nums">
                            {courier.successRate !== null ? t("couriers.successRate", { rate: units(courier.successRate) }) : t("couriers.noneFinished")}
                            {courier.failed > 0 && ` · ${t("couriers.failures", { count: courier.failed, formatted: units(courier.failed) })}`}
                          </span>
                        </span>
                        <span className="text-label whitespace-nowrap text-foreground-muted tabular-nums">
                          {t.rich("couriers.deliveries", { count: courier.deliveries, formatted: units(courier.deliveries), strong: (chunks) => <span className="font-semibold text-foreground">{chunks}</span> })}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
          </div>
        )}

        {kpis.failed.value > 0 && (
          <Panel title={t("reasons.title")} hint={t("reasons.hint")}>
            {failureReasons.length === 0 ? (
              <p className="flex items-center gap-2 text-body text-foreground-muted">
                <Hourglass className="size-4 shrink-0" aria-hidden="true" />
                {t("reasons.none", { count: kpis.failed.value, formatted: units(kpis.failed.value) })}
              </p>
            ) : (
              <ul className="grid gap-x-8 gap-y-3 md:grid-cols-2">
                {failureReasons.map((reason) => (
                  <RankedBar key={reason.code} label={reason.label} value={t("reasons.value", { deliveries: deliveries(reason.count), percent: units(reason.percent) })} share={reason.percent} />
                ))}
              </ul>
            )}
          </Panel>
        )}

      </div>
    </AgencyPage>
  );
}

/** Four figures: two a row on a phone, never a row to scroll sideways. */
function Figures({ children }: { children: React.ReactNode }) {
  const t = useTranslations("agency.statistics");
  return (
    <section aria-label={t("figuresLabel")} className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
      {children}
    </section>
  );
}

/** What the page shows before its screen has loaded. */
export function AgencyStatisticsLoading() {
  return (
    <div className="sugu-ui mx-auto flex w-full max-w-[96rem] flex-col gap-4" aria-busy="true">
      <Skeleton className="h-9 w-64 max-w-full" />
      <Skeleton className="h-24 w-full rounded-panel" />
      <Skeleton className="h-72 w-full rounded-panel" />
    </div>
  );
}
