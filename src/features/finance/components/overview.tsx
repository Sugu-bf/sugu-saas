"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpFromLine, Banknote, ChevronRight, Clock, Coins, CreditCard, Hourglass, ListChecks, PiggyBank, Receipt, ShieldAlert, Wallet } from "@/components/icons";
import { Alert, Button, ErrorState, Select, Skeleton, Stat, cn, formatMoneyFromCents, useFormatCents } from "@/design-system";
import type { FinanceProfile } from "../api";
import type { WalletEntry, WalletSummary } from "../contract";
import { useEntries, useFinanceScope, useMethods, useSummary } from "../hooks";
import { formatNumber } from "@/i18n/format";
import { FINANCE_SPACES, financePaths, spaceWording, type FinanceSpace, type SpaceWording } from "../spaces";
import { describeFinanceFailure, isForbidden, methodName } from "../wording";
import { Block, EntrySheet, FigureAmount, FinanceHeader, FinancePage, LinkRow, OperationList, useReturnFocus } from "./bits";
import { MonthlyBars, ShareRing, longMonth } from "./charts";

// The overview of a money space, after its mock-ups: what there is, what can
// be withdrawn, what moved last. Every figure is the server's.

const isMonth = (value: string | null): value is string => value !== null && /^\d{4}-\d{2}$/.test(value);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function FinanceOverview({ profile }: { profile: FinanceProfile }) {
  const space = FINANCE_SPACES[profile];
  const paths = financePaths(space);
  const scope = useFinanceScope(profile);
  const t = useTranslations("finance");
  const locale = useLocale();
  const money = useFormatCents();
  const words = spaceWording(profile, t);

  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const asked = isMonth(params.get("mois")) ? params.get("mois")! : undefined;

  const summary = useSummary(scope, asked);
  const recent = useEntries(scope, { page: 1, pageSize: 5 });
  const methods = useMethods(scope);
  const [opened, setOpened] = useState<WalletEntry | null>(null);
  const focus = useReturnFocus();
  const open = (entry: WalletEntry) => {
    focus.remember();
    setOpened(entry);
  };
  const close = () => {
    setOpened(null);
    focus.restore();
  };

  if (summary.isError && !summary.data) {
    return (
      <FinancePage>
        <FinanceHeader title={words.title} />
        {isForbidden(summary.error) ? (
          <Alert tone="warning" title={t("common.restricted")}>
            {describeFinanceFailure(summary.error, t).message}
          </Alert>
        ) : (
          // A failure is said as one: never as a balance of zero.
          <ErrorState title={t("overview.loadError")} description={describeFinanceFailure(summary.error, t).message} onRetry={() => summary.refetch()} retrying={summary.isFetching} />
        )}
      </FinancePage>
    );
  }

  const data = summary.data;
  if (!data) return <OverviewSkeleton title={words.title} />;

  const month = data.period.month;
  const setMonth = (value: string) => {
    // Read from the address itself: a change asked while another is still on its way starts from it.
    const next = new URLSearchParams(window.location.search);
    // The current month is the address without a month.
    if (value === data.monthly.at(-1)?.month) next.delete("mois");
    else next.set("mois", value);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const defaultMethod = methods.data?.find((method) => method.isDefault) ?? methods.data?.[0];
  const methodsLine = methods.isError
    ? t("overview.methodsUnavailableShort")
    : !methods.data
      ? t("common.loading")
      : methods.data.length === 0
        ? t("overview.noMethod")
        : `${defaultMethod ? methodName(defaultMethod, t) : ""}${defaultMethod?.account ? ` ${defaultMethod.account}` : ""}`;

  return (
    <FinancePage>
      <FinanceHeader
        title={words.title}
        actions={
          <div className="w-40 md:w-48">
            <Select aria-label={t("overview.monthShown")} compact value={month} onChange={(event) => setMonth(event.target.value)} options={[...data.monthly].reverse().map((entry) => ({ value: entry.month, label: capital(longMonth(entry.month, locale)) }))} />
          </div>
        }
      />

      {!data.wallet.active && (
        <Alert tone="danger" title={t("overview.suspendedTitle")}>
          {t("overview.suspendedText")}
        </Alert>
      )}

      <Figures space={space} words={words} data={data} historyHref={paths.history} refreshing={summary.isFetching} />

      <WithdrawAction data={data} href={paths.withdraw} />

      <p className="flex items-start gap-2 text-label font-normal text-foreground-muted">
        <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {words.settlementNote}
      </p>

      {/* On a phone the last operations come first, as on its mock-up; these two rows follow them. */}
      <div className="grid gap-3 max-md:order-last md:grid-cols-2">
        <LinkRow href={paths.methods} icon={CreditCard} tone="info" title={t("overview.methods")} description={methodsLine} />
        <LinkRow
          href={paths.withdrawals}
          icon={ListChecks}
          tone="brand"
          title={t("overview.withdrawals")}
          description={data.limits.pendingCount > 0 ? t("overview.pendingOf", { count: formatNumber(data.limits.pendingCount, { locale }), max: formatNumber(data.limits.maxPending, { locale }) }) : t("overview.noPending")}
        />
      </div>

      <div className={cn("grid gap-4", profile === "agency" ? "xl:grid-cols-3" : "lg:grid-cols-5")}>
        <Block title={words.chartTitle} className={profile === "agency" ? "" : "lg:col-span-3"}>
          <p className="mb-4 text-label font-normal text-foreground-muted">
            {t.rich("overview.period", {
              month: capital(longMonth(month, locale)),
              amount: money(data.period.earned),
              earnings: words.earnings(data.period.count),
              strong: (chunks) => <span className="font-semibold text-foreground tabular-nums">{chunks}</span>,
            })}
          </p>
          <MonthlyBars months={data.monthly} selected={month} label={words.chartTitle} />
        </Block>

        {profile === "agency" && (
          <Block title={t("overview.byPayment")} className="@container">
            <p className="mb-4 text-label font-normal text-foreground-muted">{t("overview.byPaymentText", { month: longMonth(month, locale) })}</p>
            <ShareRing
              caption={t("overview.byPaymentCaption", { month: longMonth(month, locale) })}
              total={data.period.earned}
              shares={[
                { key: "online", label: t("overview.paidOnline"), amount: data.period.byPayment.online, stroke: "stroke-info-icon", dot: "bg-info-icon" },
                { key: "cod", label: t("overview.paidOnDelivery"), amount: data.period.byPayment.cod, stroke: "stroke-success-icon", dot: "bg-success-icon" },
                { key: "cod_mixte", label: t("overview.codMixte"), amount: data.period.byPayment.codMixte, stroke: "stroke-brand", dot: "bg-brand" },
              ]}
            />
          </Block>
        )}

        <Block title={words.recentTitle} action={{ label: t("overview.seeAll"), href: paths.history }} className={cn("max-lg:order-first", profile === "agency" ? "max-xl:order-first" : "lg:col-span-2")}>
          <OperationList
            label={words.recentTitle}
            entries={recent.data?.rows ?? []}
            profile={profile}
            onOpen={open}
            load={{ loading: !recent.data && !recent.isError, failed: recent.isError && !recent.data, errorMessage: describeFinanceFailure(recent.error, t).message, onRetry: () => recent.refetch() }}
            empty={{ icon: Receipt, title: t("overview.emptyTitle"), description: t("overview.emptyText") }}
          />
        </Block>
      </div>

      <EntrySheet entry={opened} profile={profile} onClose={close} />
    </FinancePage>
  );
}

/**
 * The balance, first and largest, then the figures around it. Two a row on a
 * phone, the balance on a row of its own; one row on a desk.
 */
function Figures({ space, words, data, historyHref, refreshing }: { space: FinanceSpace; words: SpaceWording; data: WalletSummary; historyHref: string; refreshing: boolean }) {
  const t = useTranslations("finance");
  const locale = useLocale();
  const money = useFormatCents();
  const month = longMonth(data.period.month, locale);
  const columns = space.holdsCash ? "lg:grid-cols-5" : "lg:grid-cols-4";

  return (
    <section aria-label={t("overview.keyFigures")} aria-busy={refreshing || undefined} className={cn("grid grid-cols-2 gap-2.5 md:gap-3", columns)}>
      <Link
        href={historyHref}
        aria-label={t("overview.balanceLink", { label: words.balanceLabel, amount: money(data.available) })}
        className="col-span-2 flex min-w-0 items-center gap-3 rounded-panel border border-border-strong bg-surface p-4 transition-colors duration-100 hover:border-primary lg:col-span-1 lg:flex-col lg:items-start lg:gap-0"
      >
        <Wallet className="size-6 shrink-0 text-foreground lg:size-5" strokeWidth={1.75} aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col lg:mt-3 lg:w-full">
          <span className="text-label text-foreground-muted lg:order-2 lg:mt-0.5">{words.balanceLabel}</span>
          {/* Never cut: a balance of several millions wraps before it hides a digit. */}
          <span className="text-[1.625rem] leading-9 font-bold tracking-tight text-foreground tabular-nums [overflow-wrap:anywhere] lg:order-1 lg:text-kpi">{money(data.available)}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-foreground-subtle lg:hidden" aria-hidden="true" />
      </Link>

      <Stat layout="figure" icon={Hourglass} label={t("overview.inWithdrawal")} value={<FigureAmount cents={data.inWithdrawal} />} hint={data.limits.pendingCount > 0 ? t("overview.requests", { count: data.limits.pendingCount }) : t("overview.noRequest")} />
      <Stat layout="figure" icon={PiggyBank} label={words.totalLabel} value={<FigureAmount cents={data.earnedTotal} />} hint={t("overview.withdrawn", { amount: money(data.withdrawn) })} />
      <Stat
        layout="figure"
        icon={Banknote}
        label={words.monthLabel}
        value={<FigureAmount cents={data.period.earned} />}
        hint={data.period.withdrawalFees > 0 ? t("overview.periodFees", { amount: money(data.period.withdrawalFees) }) : month}
        className={cn(!space.holdsCash && "max-lg:col-span-2")}
      />
      {data.cashHeld !== null && <Stat layout="figure" icon={Coins} label={t("overview.cashHeld")} value={<FigureAmount cents={data.cashHeld} fcfa />} hint={t("overview.cashHeldHint")} />}
    </section>
  );
}

/** The one action of the screen. It is offered only when the server says a withdrawal can be asked. */
function WithdrawAction({ data, href }: { data: WalletSummary; href: string }) {
  const t = useTranslations("finance");
  const locale = useLocale();
  if (!data.withdrawal.allowed) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="warning" title={t("common.unavailableTitle")}>
          {data.withdrawal.blockedMessage ?? t("common.unavailableText")}
        </Alert>
        <Button variant="primary" icon={ShieldAlert} disabled className="w-full md:w-auto md:self-end">
          {t("common.requestWithdrawal")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
      <p className="text-label font-normal text-foreground-muted max-md:order-2 max-md:text-center">
        {t("overview.limits", { min: formatMoneyFromCents(data.limits.min), max: formatMoneyFromCents(data.limits.max) })}
        {data.limits.feeRate > 0 ? t("overview.feeRate", { rate: formatNumber(data.limits.feeRate * 100, { locale }) }) : t("overview.noFee")}
      </p>
      <Button asChild variant="primary" icon={ArrowUpFromLine} className="w-full md:w-auto">
        <Link href={href}>{t("common.requestWithdrawal")}</Link>
      </Button>
    </div>
  );
}

export function OverviewSkeleton({ title }: { title: string }) {
  const t = useTranslations("finance");
  return (
    <FinancePage aria-busy>
      <p role="status" className="sr-only">
        {t("common.loadingFinances")}
      </p>
      <FinanceHeader title={title} />
      <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4">
        <Skeleton className="col-span-2 h-24 rounded-panel lg:col-span-1 lg:h-28" />
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-24 rounded-panel lg:h-28" />
        ))}
      </div>
      <Skeleton className="h-11 rounded-button" />
      <div className="grid gap-4 lg:grid-cols-5">
        <Skeleton className="h-72 rounded-panel lg:col-span-3" />
        <Skeleton className="h-72 rounded-panel lg:col-span-2" />
      </div>
    </FinancePage>
  );
}
