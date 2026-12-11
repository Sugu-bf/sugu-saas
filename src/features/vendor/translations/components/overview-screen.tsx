"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  Ban,
  Clock,
  CircleDashed,
  Hourglass,
  Languages,
  Sparkles,
  X,
  XCircle,
  type AppIcon,
} from "@/components/icons";
import {
  Button,
  DataTable,
  PageHeader,
  Skeleton,
  Stat,
  Toolbar,
  ToolbarCount,
  ToolbarFilter,
  ToolbarSearch,
  type DataTableColumn,
} from "@/design-system";
import { loadStateOf } from "@/lib/query/load-state";
import { replaceUrlQuery } from "@/lib/utils/replace-url-query";
import { formatDate } from "@/i18n/format";
import { LOCALE_META, isLocale } from "@/i18n/locales";
import { ProductThumb, formatUnits } from "@/features/vendor/catalog/components/product-bits";
import { useDescribeCatalogFailure } from "@/features/vendor/catalog/errors";
import { OVERVIEW_PAGE_SIZE } from "../api";
import { OVERVIEW_STATES, type OverviewRow, type OverviewState } from "../contract";
import { useTranslationOverview } from "../hooks";
import { LocaleStatusBadge, type TranslationsT } from "./badges";

// ============================================================
// Translations of the whole catalogue (/vendor/translations), the
// page the daily e-mail links to: how many products are in each
// state, then the products, filtered by language, state and search,
// each with where every target language stands. Counting, filtering
// and paging are the server's, over the whole catalogue.
// ============================================================

const STATE_ICON: Record<OverviewState, AppIcon> = {
  to_review: Sparkles,
  pending: Clock,
  rejected: XCircle,
  stale: AlertTriangle,
  failed: XCircle,
  in_progress: Hourglass,
  not_translated: CircleDashed,
  opted_out: Ban,
};

export interface OverviewListState {
  locale: string;
  state: OverviewState | "";
  search: string;
  page: number;
}

interface ReadableParams {
  get(name: string): string | null;
}

/** Filters carried by the address. Anything not recognised is dropped. */
export function readOverviewState(params: ReadableParams): OverviewListState {
  const locale = params.get("locale") ?? "";
  const state = params.get("state") ?? "";
  const page = Number(params.get("page"));
  return {
    locale: /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(locale) ? locale : "",
    state: (OVERVIEW_STATES as readonly string[]).includes(state) ? (state as OverviewState) : "",
    search: (params.get("q") ?? "").trim().slice(0, 100),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function writeOverviewState(state: OverviewListState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.locale) params.set("locale", state.locale);
  if (state.state) params.set("state", state.state);
  if (state.search) params.set("q", state.search);
  if (state.page > 1) params.set("page", String(state.page));
  return params;
}

const localeName = (code: string) =>
  isLocale(code) ? LOCALE_META[code].label : code.toUpperCase();

function columns(t: TranslationsT, locale: string): DataTableColumn<OverviewRow>[] {
  return [
    {
      id: "product",
      header: t("overview.columns.product"),
      mobile: "title",
      cell: (row) => (
        <span className="flex min-w-0 items-center gap-3">
          <ProductThumb src={row.image} />
          <span className="min-w-0">
            <Link
              href={`/vendor/products/${row.id}/translations`}
              className="line-clamp-2 rounded-compact font-medium break-words text-foreground underline-offset-2 hover:underline"
            >
              {row.name}
            </Link>
            {row.sku && (
              <span className="block truncate text-meta text-foreground-muted">{row.sku}</span>
            )}
          </span>
        </span>
      ),
    },
    {
      id: "source",
      header: t("overview.columns.source"),
      mobile: "field",
      cell: (row) =>
        row.sourceLocale ? (
          localeName(row.sourceLocale)
        ) : (
          <span className="text-foreground-muted">{t("overview.sourceUnknown")}</span>
        ),
    },
    {
      id: "locales",
      header: t("overview.columns.locales"),
      mobile: "detail",
      cell: (row) => <LocaleLines row={row} />,
    },
    {
      id: "updated",
      header: t("overview.columns.updated"),
      mobile: "hidden",
      className: "hidden @4xl:table-cell",
      cell: (row) =>
        formatDate(
          row.updatedAt,
          { locale },
          { day: "2-digit", month: "short", year: "numeric" },
        ) || "—",
    },
  ];
}

/** One line per target language: its status, and what waits on it. */
function LocaleLines({ row }: { row: OverviewRow }) {
  const t = useTranslations("vendorTranslations.overview");
  if (row.locales.length === 0) return <span className="text-foreground-muted">—</span>;
  return (
    <ul className="flex flex-col gap-1">
      {row.locales.map((entry) => {
        const notes = [
          entry.counts.new > 0 ? t("notes.new", { count: entry.counts.new }) : null,
          entry.counts.pending > 0 ? t("notes.pending", { count: entry.counts.pending }) : null,
          entry.counts.rejected > 0 ? t("notes.rejected", { count: entry.counts.rejected }) : null,
          entry.counts.stale > 0 ? t("notes.stale", { count: entry.counts.stale }) : null,
        ].filter(Boolean);
        return (
          <li key={entry.locale} className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className="w-16 shrink-0 text-meta font-medium text-foreground"
              lang={entry.locale}
            >
              {entry.name}
            </span>
            <LocaleStatusBadge status={entry.status} />
            {notes.length > 0 && (
              <span className="text-meta text-foreground-muted">{notes.join(" · ")}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function TranslationOverviewLoading() {
  const t = useTranslations("vendorTranslations.overview");
  return (
    <div className="sugu-ui mx-auto flex w-full max-w-7xl flex-col gap-4" aria-busy="true">
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Skeleton className="h-7 w-56" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className="h-20 rounded-panel" />
        ))}
      </div>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-72 w-full rounded-panel" />
    </div>
  );
}

export function TranslationOverviewScreen() {
  const t = useTranslations("vendorTranslations");
  const locale = useLocale();
  const describeFailure = useDescribeCatalogFailure();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [state, setListState] = useState<OverviewListState>(() => readOverviewState(searchParams));
  const setState = useCallback((patch: Partial<OverviewListState>) => {
    // Any change but the page itself goes back to the first page.
    setListState((current) => ({ ...current, page: 1, ...patch }));
  }, []);

  const query = writeOverviewState(state).toString();
  const urlQuery = writeOverviewState(readOverviewState(searchParams)).toString();
  const writtenQuery = useRef(urlQuery);
  useEffect(() => {
    if (query === writtenQuery.current) return;
    writtenQuery.current = query;
    replaceUrlQuery(pathname, query);
  }, [pathname, query]);
  useEffect(() => {
    // The address changed from outside (back, forward, a link): follow it.
    if (urlQuery === writtenQuery.current) return;
    writtenQuery.current = urlQuery;
    setListState(readOverviewState(new URLSearchParams(urlQuery)));
  }, [urlQuery]);

  const [searchInput, setSearchInput] = useState(state.search);
  const [appliedSearch, setAppliedSearch] = useState(state.search);
  if (appliedSearch !== state.search) {
    setAppliedSearch(state.search);
    setSearchInput(state.search);
  }

  const overview = useTranslationOverview({
    locale: state.locale || undefined,
    state: state.state || undefined,
    search: state.search || undefined,
    page: state.page,
  });
  const page = overview.data;
  const loadState = loadStateOf(overview);
  const narrowed = Boolean(state.locale || state.state || state.search);
  const showAll = () => setState({ locale: "", state: "", search: "" });

  const localeOptions = useMemo(() => {
    const codes = new Set(page?.locales ?? []);
    if (state.locale) codes.add(state.locale);
    return [
      { value: "", label: t("overview.allLocales") },
      ...[...codes].map((code) => ({ value: code, label: localeName(code) })),
    ];
  }, [page?.locales, state.locale, t]);

  const tableColumns = useMemo(() => columns(t, locale), [t, locale]);

  const empty = narrowed
    ? {
        title: t("overview.noMatch"),
        description: t("overview.noMatchHint"),
        action: (
          <Button icon={X} onClick={showAll}>
            {t("overview.showAll")}
          </Button>
        ),
      }
    : { icon: Languages, title: t("overview.empty"), description: t("overview.emptyHint") };

  return (
    <div className="sugu-ui mx-auto flex w-full max-w-7xl flex-col gap-4">
      <PageHeader
        title={t("overview.title")}
        description={t("overview.description")}
        hideDescriptionOnPhone
      />

      <section
        aria-label={t("overview.summaryLabel")}
        className="grid grid-cols-2 gap-3 md:grid-cols-4"
      >
        {OVERVIEW_STATES.map((code) => (
          <Stat
            key={code}
            label={t(`states.${code}`)}
            value={page ? formatUnits(page.summary[code], locale) : "—"}
            icon={STATE_ICON[code]}
            layout="figure"
            loading={!page && loadState === "loading"}
            pressed={state.state === code}
            onSelect={() => setState({ state: state.state === code ? "" : code })}
          />
        ))}
      </section>

      <Toolbar
        search={
          <ToolbarSearch
            label={t("overview.search")}
            value={searchInput}
            onValueChange={setSearchInput}
            onSubmit={(value) => setState({ search: value.trim() })}
          />
        }
        filters={
          <>
            <ToolbarFilter
              label={t("overview.localeFilter")}
              value={state.locale}
              onValueChange={(value) => setState({ locale: value })}
              options={localeOptions}
            />
            <ToolbarFilter
              label={t("overview.stateFilter")}
              value={state.state}
              onValueChange={(value) => setState({ state: value as OverviewState | "" })}
              options={[
                { value: "", label: t("overview.allStates") },
                ...OVERVIEW_STATES.map((code) => ({ value: code, label: t(`states.${code}`) })),
              ]}
            />
          </>
        }
        activeFilterCount={(state.locale ? 1 : 0) + (state.state ? 1 : 0)}
        onResetFilters={() => setState({ locale: "", state: "" })}
        count={
          <ToolbarCount
            total={page?.total}
            noun={{ one: t("overview.noun.one"), other: t("overview.noun.other") }}
          />
        }
        countAction={
          narrowed ? (
            <Button variant="quiet" size="compact" icon={X} onClick={showAll}>
              {t("overview.showAll")}
            </Button>
          ) : undefined
        }
      />

      <DataTable
        caption={t("overview.title")}
        columns={tableColumns}
        rows={page?.rows ?? []}
        getRowId={(row) => row.id}
        state={loadState}
        refreshing={overview.isFetching && loadState === "ready"}
        error={{
          title: t("overview.loadError"),
          description: describeFailure(overview.error).message,
          onRetry: () => overview.refetch(),
          retrying: overview.isFetching,
        }}
        empty={empty}
        rowActions={(row) => (
          <Button asChild size="compact" icon={Languages}>
            <Link
              href={`/vendor/products/${row.id}/translations`}
              aria-label={t("overview.openLabel", { name: row.name })}
            >
              {t("overview.open")}
            </Link>
          </Button>
        )}
        rowActionsLabel={t("overview.columns.actions")}
        mobileRowActions="footer"
        pagination={{
          page: state.page,
          pageSize: page?.pageSize ?? OVERVIEW_PAGE_SIZE,
          total: page?.total ?? 0,
          onPageChange: (next: number) => setState({ page: next }),
          itemLabel: t("overview.noun.other"),
        }}
      />
    </div>
  );
}
