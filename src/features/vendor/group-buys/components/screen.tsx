"use client";

import { useId } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Archive, Banknote, CheckCircle2, Hourglass, Package, RefreshCw, Settings2, ShoppingBag, Tags, Users } from "@/components/icons";
import { Alert, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, Stat, Tabs, TabsContent, TabsList, TabsTrigger, asCents, centsToFrancs } from "@/design-system";
import { Amount } from "@/features/vendor/clients/components/bits";
import { formatNumber } from "@/i18n/format";
import type { GroupBuy, GroupBuyList, GroupBuyPage, StoreGroupBuying } from "../contract";
import { useGroupBuySummary, useGroupBuyingSettings, useGroupBuys } from "../hooks";
import { GROUP_BUYING_SETTINGS, GroupBuyCard, GroupBuysPage, GroupListSkeleton, PRODUCTS, describeLoadFailure, useServerNow } from "./bits";

const TAB_PARAM = "onglet";
const PAST_TAB = "termines";

/**
 * `/vendor/group-buys`: the groups customers run on the seller's products.
 * Two lists of one page, running and past (`?onglet=termines`), under the
 * figures of the last 30 days. Everything is the server's: states, prices,
 * quantities and counts; the page only measures the time left.
 */
export function GroupBuysScreen() {
  const t = useTranslations("vendor.groupBuys");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const list: GroupBuyList = params.get(TAB_PARAM) === PAST_TAB ? "past" : "running";

  const summary = useGroupBuySummary();
  const settings = useGroupBuyingSettings();
  const stores = settings.data?.stores ?? null;
  const switchedOff = stores !== null && stores.length > 0 && stores.every((store) => !store.enabled);

  const setList = (next: string) => router.replace(next === "past" ? `${pathname}?${TAB_PARAM}=${PAST_TAB}` : pathname, { scroll: false });

  return (
    <GroupBuysPage>
      <PageHeader
        title={t("header.title")}
        description={t("header.description")}
        hideDescriptionOnPhone
        secondaryActions={[{ label: t("header.settings"), icon: Settings2, href: GROUP_BUYING_SETTINGS }]}
      />

      {switchedOff && (
        <Alert
          tone="info"
          title={t("disabled.title")}
          actionsPlacement="end"
          actions={
            <Button asChild size="compact" icon={Settings2}>
              <Link href={GROUP_BUYING_SETTINGS}>{t("disabled.action")}</Link>
            </Button>
          }
        >
          {t("disabled.body")}
        </Alert>
      )}

      <SummaryBand summary={summary} />

      <Tabs value={list} onValueChange={setList}>
        <TabsList label={t("tabs.label")}>
          <TabsTrigger value="running" count={summary.data?.running}>
            {t("tabs.running")}
          </TabsTrigger>
          <TabsTrigger value="past">{t("tabs.past")}</TabsTrigger>
        </TabsList>
        <TabsContent value="running">
          <GroupList list="running" stores={stores} />
        </TabsContent>
        <TabsContent value="past">
          <GroupList list="past" stores={stores} />
        </TabsContent>
      </Tabs>
    </GroupBuysPage>
  );
}

// ── The last 30 days ────────────────────────────────────────

function SummaryBand({ summary }: { summary: ReturnType<typeof useGroupBuySummary> }) {
  const headingId = useId();
  const t = useTranslations("vendor.groupBuys");
  const locale = useLocale();
  const units = (value: number) => formatNumber(value, { locale });

  if (summary.isError) {
    return (
      <Alert
        tone="warning"
        title={t("summary.error")}
        actions={
          <Button size="compact" icon={RefreshCw} loading={summary.isFetching} onClick={() => void summary.refetch()}>
            {t("summary.retry")}
          </Button>
        }
      />
    );
  }

  const data = summary.data;
  const loading = summary.isPending;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="text-label font-medium text-foreground-muted">
        {t("summary.heading")}
      </h2>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3 2xl:grid-cols-6">
        <Stat layout="figure" icon={Users} label={t("summary.groupsStarted")} value={data && units(data.groupsStarted)} loading={loading} />
        <Stat layout="figure" icon={CheckCircle2} label={t("summary.groupsLocked")} value={data && units(data.groupsLocked)} loading={loading} />
        <Stat layout="figure" icon={Hourglass} label={t("summary.running")} value={data && units(data.running)} hint={t("summary.runningHint")} loading={loading} />
        <Stat layout="figure" icon={ShoppingBag} label={t("summary.orders")} value={data && units(data.orders)} loading={loading} />
        <Stat layout="figure" icon={Package} label={t("summary.units")} value={data && units(data.units)} loading={loading} />
        <Stat layout="figure" icon={Banknote} label={t("summary.revenue")} value={data && <Amount francs={centsToFrancs(asCents(data.revenue))} />} loading={loading} />
      </div>
    </section>
  );
}

// ── A list ──────────────────────────────────────────────────

/** The groups of every page loaded. One opened between two pages pushes the others down: it would come twice. */
function uniqueGroups(pages: GroupBuyPage[]): GroupBuy[] {
  const seen = new Set<string>();
  const groups: GroupBuy[] = [];
  for (const page of pages) {
    for (const group of page.items) {
      if (seen.has(group.code)) continue;
      seen.add(group.code);
      groups.push(group);
    }
  }
  return groups;
}

function GroupList({ list, stores }: { list: GroupBuyList; stores: StoreGroupBuying[] | null }) {
  const t = useTranslations("vendor.groupBuys");
  const query = useGroupBuys(list);
  const pages = query.data?.pages ?? [];
  const groups = uniqueGroups(pages);
  // The page read last carries the freshest "now" of the server.
  const serverNow = useServerNow(pages[pages.length - 1]?.clock ?? null);
  const label = list === "running" ? t("list.runningLabel") : t("list.pastLabel");

  if (query.isPending) {
    return (
      <>
        <span className="sr-only" role="status">
          {t("list.loading")}
        </span>
        <GroupListSkeleton />
      </>
    );
  }

  if (query.isError && groups.length === 0) {
    return (
      <Card>
        <ErrorState title={t("list.errorTitle")} description={describeLoadFailure(query.error, t)} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      </Card>
    );
  }

  if (groups.length === 0) {
    return (
      <Card>
        <EmptyGroups list={list} stores={stores} />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul aria-label={label} className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((group) => (
          <li key={group.code} className="min-w-0">
            <GroupBuyCard group={group} serverNow={serverNow} showStore={(stores?.length ?? 0) > 1} />
          </li>
        ))}
      </ul>
      {query.isFetchNextPageError ? (
        <p role="alert" className="text-meta text-danger-fg">
          {t("list.nextPageError")}
        </p>
      ) : (
        query.isRefetchError && (
          <p role="alert" className="text-meta text-danger-fg">
            {t("list.refetchError")}
          </p>
        )
      )}
      {query.hasNextPage && (
        <div className="flex justify-center">
          <Button onClick={() => void query.fetchNextPage()} loading={query.isFetchingNextPage}>
            {t("list.more")}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Says why the list is empty, and what would fill it. */
function EmptyGroups({ list, stores }: { list: GroupBuyList; stores: StoreGroupBuying[] | null }) {
  const t = useTranslations("vendor.groupBuys");
  if (list === "past") {
    return <EmptyState icon={Archive} title={t("empty.pastTitle")} description={t("empty.pastDescription")} />;
  }

  const enabled = stores?.filter((store) => store.enabled) ?? [];
  if (stores && stores.length > 0 && enabled.length === 0) {
    // The banner above the figures carries the way to turn it on.
    return <EmptyState icon={Users} title={t("empty.runningTitle")} description={t("empty.offDescription")} />;
  }
  if (enabled.length > 0 && enabled.every((store) => store.productsWithTiers === 0)) {
    return (
      <EmptyState
        icon={Tags}
        title={t("empty.runningTitle")}
        description={t("empty.noTiersDescription")}
        action={
          <Button asChild variant="primary" icon={Package}>
            <Link href={PRODUCTS}>{t("empty.noTiersAction")}</Link>
          </Button>
        }
      />
    );
  }
  return (
    <EmptyState
      icon={Users}
      title={t("empty.runningTitle")}
      description={t("empty.defaultDescription")}
    />
  );
}

/** What the page shows before its screen has read the address. */
export function GroupBuysLoading() {
  return (
    <GroupBuysPage aria-busy>
      <Skeleton className="h-9 w-64 max-w-full" />
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3 2xl:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <Skeleton key={index} className="h-28 w-full rounded-panel" />
        ))}
      </div>
      <Skeleton className="h-10 w-56 max-w-full" />
      <GroupListSkeleton />
    </GroupBuysPage>
  );
}
