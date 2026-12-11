"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Boxes, Eye, LayoutGrid, List, MoreHorizontal, PackagePlus, Pencil, Plus, Trash2, X } from "@/components/icons";
import {
  Button,
  ButtonGroup,
  ConfirmDialog,
  DataTable,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  IconButton,
  Money,
  PageHeader,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Toolbar,
  ToolbarCount,
  ToolbarFilter,
  ToolbarSearch,
  productStatus,
  useStatusTranslator,
  type DataTableColumn,
  type SortState,
} from "@/design-system";
import { loadStateOf } from "@/lib/query/load-state";
import { replaceUrlQuery } from "@/lib/utils/replace-url-query";
import { PRODUCTS_PAGE_SIZE, type ProductListFilters, type ProductSortKey } from "@/features/vendor/catalog/api";
import { ProductThumb, StockCell, formatUnits } from "@/features/vendor/catalog/components/product-bits";
import { ProductGrid } from "@/features/vendor/catalog/components/product-grid";
import { usePublicationActions } from "@/features/vendor/catalog/components/publication-actions";
import { PRODUCT_STATUS_CODES, type ProductListItem, type StockLevel } from "@/features/vendor/catalog/contract";
import { useDescribeCatalogFailure } from "@/features/vendor/catalog/errors";
import type { CatalogT } from "@/features/vendor/catalog/i18n";
import { formatDate } from "@/i18n/format";
import { useDeleteProduct, useProductCounts, useProducts } from "@/features/vendor/catalog/hooks";
import { useProductsView } from "@/features/vendor/catalog/view-preference";
import { DEFAULT_LIST_STATE, readListState, writeListState, type ListState } from "./list-state";

/** Tabs always shown; the other statuses get a tab only when they hold products. */
const MAIN_TABS = ["active", "draft", "submitted"] as const;

/** Stock filter; labels in `vendorCatalog.list.stockFilter`. */
const STOCK_OPTIONS: { value: StockLevel | ""; label: "all" | "inStock" | "lowStock" | "outOfStock" }[] = [
  { value: "", label: "all" },
  { value: "in_stock", label: "inStock" },
  { value: "low_stock", label: "lowStock" },
  { value: "out_of_stock", label: "outOfStock" },
];

/**
 * The orders a seller asks for, by name. The table headers set the same two
 * values; this list is the way to sort the grid, and either view on a phone.
 */
const SORT_OPTIONS = [
  { value: "created-desc", sort: "created", direction: "desc" },
  { value: "created-asc", sort: "created", direction: "asc" },
  { value: "name-asc", sort: "name", direction: "asc" },
  { value: "name-desc", sort: "name", direction: "desc" },
  { value: "price-asc", sort: "price", direction: "asc" },
  { value: "price-desc", sort: "price", direction: "desc" },
  { value: "stock-asc", sort: "stock", direction: "asc" },
  { value: "stock-desc", sort: "stock", direction: "desc" },
] as const satisfies readonly { value: string; sort: ProductSortKey; direction: "asc" | "desc" }[];

/** Table column to sort key of the API, and back. */
const SORT_COLUMN: Record<ProductSortKey, string> = { created: "created", name: "product", price: "price", stock: "stock" };
const SORT_KEY: Record<string, ProductSortKey> = { created: "created", product: "name", price: "price", stock: "stock" };

const DAY: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" };

function formatDay(iso: string | null, locale: string): string {
  return formatDate(iso, { locale }, DAY) || "—";
}

function columns(t: CatalogT, locale: string): DataTableColumn<ProductListItem>[] {
  return [
  {
    id: "product",
    header: t("list.columns.product"),
    mobile: "title",
    sortable: true,
    cell: (product) => (
      <span className="flex min-w-0 items-center gap-3">
        <ProductThumb src={product.image} />
        <span className="min-w-0">
          <Link
            href={`/vendor/products/${product.id}`}
            className="line-clamp-2 rounded-compact font-medium break-words text-foreground underline-offset-2 hover:underline"
          >
            {product.name}
          </Link>
          <span className="block truncate text-meta text-foreground-muted">
            {product.sku}
            {/* Narrow tables have no category column: it is said here. */}
            {product.category && (
              <span className="hidden @2xl:inline @4xl:hidden">
                {product.sku && " · "}
                {product.category}
              </span>
            )}
          </span>
        </span>
      </span>
    ),
  },
  // Tablet composition (container 672 to 896px): product, status, stock,
  // price and actions. Category and creation date join as room allows.
  {
    id: "category",
    header: t("list.columns.category"),
    mobile: "detail",
    className: "hidden @4xl:table-cell",
    cell: (product) => product.category ?? <span className="text-foreground-muted">{t("list.noCategory")}</span>,
  },
  {
    id: "status",
    header: t("list.columns.status"),
    mobile: "badge",
    cell: (product) => <StatusBadge domain="product" code={product.status} />,
  },
  {
    id: "stock",
    header: t("list.columns.stock"),
    numeric: true,
    sortable: true,
    cell: (product) => <StockCell stock={product.stock} level={product.stockLevel} />,
  },
  {
    id: "price",
    header: t("list.columns.price"),
    numeric: true,
    sortable: true,
    cell: (product) => (
      <span className="inline-flex flex-col items-end">
        <Money francs={product.priceFrancs} className="font-medium" />
        {product.hasVariants && <span className="text-meta text-foreground-muted">{t("list.withVariants")}</span>}
      </span>
    ),
  },
  {
    id: "created",
    header: t("list.columns.created"),
    sortable: true,
    mobile: "detail",
    className: "hidden whitespace-nowrap @5xl:table-cell",
    cell: (product) => <span className="tabular-nums">{formatDay(product.createdAt, locale)}</span>,
  },
  ];
}

/** How many products the catalogue holds, next to the page title. */
function CatalogueSize({ total }: { total: number | undefined }) {
  const t = useTranslations("vendorCatalog.list");
  if (total === undefined) return null;
  return <span className="text-section-title font-normal text-foreground-muted tabular-nums">{t("size", { count: total })}</span>;
}

export function ProductsContent() {
  const t = useTranslations("vendorCatalog");
  const ts = useStatusTranslator();
  const locale = useLocale();
  const describeFailure = useDescribeCatalogFailure();
  const tableColumns = useMemo(() => columns(t, locale), [t, locale]);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // The list state lives here and is mirrored in the URL: a reload, a shared
  // link or "back" from a product lands on the same tab, search, filter, sort
  // and page. Local state first, so two quick changes never lose one.
  const [state, setListState] = useState<ListState>(() => readListState(searchParams));
  const setState = useCallback((patch: Partial<ListState>) => {
    // Any change but the page itself goes back to the first page.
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
    // The URL changed from outside (back, forward, a link): follow it.
    if (urlQuery === writtenQuery.current) return;
    writtenQuery.current = urlQuery;
    setListState(readListState(new URLSearchParams(urlQuery)));
  }, [urlQuery]);

  // The search box follows the applied search (cleared filters, back button)
  // without losing what is being typed.
  const [searchInput, setSearchInput] = useState(state.search);
  const [appliedSearch, setAppliedSearch] = useState(state.search);
  if (appliedSearch !== state.search) {
    setAppliedSearch(state.search);
    setSearchInput(state.search);
  }

  const filters: ProductListFilters = useMemo(
    () => ({
      status: state.status || undefined,
      category: state.category || undefined,
      stock: state.stock || undefined,
      search: state.search || undefined,
      sort: state.sort,
      direction: state.direction,
    }),
    [state],
  );

  const products = useProducts({ ...filters, page: state.page });
  const counts = useProductCounts();
  const remove = useDeleteProduct();
  const [toDelete, setToDelete] = useState<ProductListItem | null>(null);
  const publication = usePublicationActions();
  const [view, setView] = useProductsView();

  const page = products.data;
  const loadState = loadStateOf(products);
  const narrowed = Boolean(state.status || state.search || state.stock || state.category);
  const showAll = () => setState({ status: "", search: "", stock: "", category: "" });

  // The categories this catalogue is filed under, as the server counts them:
  // the filter never offers one that would return nothing.
  const categories = counts.data?.byCategory;
  const categoryOptions = useMemo(() => {
    const options = (categories ?? []).map((category) => ({ value: category.id, label: t("list.categoryOption", { name: category.name, count: formatUnits(category.count, locale) }) }));
    // The category in force stays in the list when it holds no product any
    // more (its last one was deleted, the link is old), or is not known yet.
    if (state.category && !options.some((option) => option.value === state.category)) {
      options.push({ value: state.category, label: categories ? t("list.categoryEmpty") : t("list.categorySelected") });
    }
    return [{ value: "", label: t("list.allCategories") }, ...options];
  }, [categories, state.category, t, locale]);
  // Shown while the counters load, so the row does not shift when they arrive.
  const filtersByCategory = counts.isPending || categoryOptions.length > 1;

  const tabs = useMemo(() => {
    const byStatus = counts.data?.byStatus ?? {};
    const extra = PRODUCT_STATUS_CODES.filter(
      (code) => !MAIN_TABS.includes(code as (typeof MAIN_TABS)[number]) && ((byStatus[code] ?? 0) > 0 || state.status === code),
    );
    return [...MAIN_TABS, ...extra];
  }, [counts.data, state.status]);

  async function deleteProduct(product: ProductListItem) {
    try {
      await remove.mutateAsync(product.id);
      toast.success(t("delete.done", { name: product.name }));
    } catch (error) {
      toast.error(describeFailure(error).message);
      // Keeps the dialog open; the list is refetched by the mutation.
      throw error;
    }
  }

  const sort: SortState = { columnId: SORT_COLUMN[state.sort], direction: state.direction };

  // One menu for both views; on a picture it needs a surface of its own.
  const productMenu = (product: ProductListItem, onPicture = false) => (
    <DropdownMenu trigger={<IconButton icon={MoreHorizontal} label={t("list.menu.actions", { name: product.name })} variant={onPicture ? "secondary" : "quiet"} />}>
      <DropdownMenuItem icon={Eye} onSelect={() => router.push(`/vendor/products/${product.id}`)}>
        {t("list.menu.open")}
      </DropdownMenuItem>
      <DropdownMenuItem icon={Pencil} onSelect={() => router.push(`/vendor/products/${product.id}/edit`)}>
        {t("list.menu.edit")}
      </DropdownMenuItem>
      {product.publicationActions.length > 0 && <DropdownMenuSeparator />}
      {publication.entries(product).map((entry) => (
        <DropdownMenuItem key={entry.action} icon={entry.icon} onSelect={entry.onSelect}>
          {entry.label}
        </DropdownMenuItem>
      ))}
      <DropdownMenuSeparator />
      <DropdownMenuItem icon={Trash2} tone="danger" onSelect={() => setToDelete(product)}>
        {t("list.menu.delete")}
      </DropdownMenuItem>
    </DropdownMenu>
  );

  const loadError = {
    title: t("list.loadError"),
    description: describeFailure(products.error).message,
    onRetry: () => products.refetch(),
    retrying: products.isFetching,
  };

  const emptyList = narrowed
    ? {
        title: t("list.noMatch"),
        description: t("list.noMatchHint"),
        action: (
          <Button icon={X} onClick={showAll}>
            {t("list.showAll")}
          </Button>
        ),
      }
    : {
        icon: PackagePlus,
        title: t("list.empty"),
        description: t("list.emptyHint"),
        action: (
          <Button asChild variant="primary" icon={Plus}>
            <Link href="/vendor/products/new">{t("list.newProduct")}</Link>
          </Button>
        ),
      };

  const pagination = {
    page: state.page,
    pageSize: page?.pageSize ?? PRODUCTS_PAGE_SIZE,
    total: page?.total ?? 0,
    onPageChange: (next: number) => setState({ page: next }),
    itemLabel: t("list.noun.other"),
  };

  return (
    <div className="sugu-ui mx-auto flex w-full max-w-7xl flex-col gap-4">
      <PageHeader
        title={t("list.title")}
        titleAddon={<CatalogueSize total={counts.data?.total} />}
        description={t("list.description")}
        hideDescriptionOnPhone
        primaryAction={{ label: t("list.newProduct"), icon: Plus, href: "/vendor/products/new" }}
        secondaryActions={[{ label: t("list.inventory"), icon: Boxes, href: "/vendor/inventory" }]}
      />

      <Tabs value={state.status || "all"} onValueChange={(value) => setState({ status: value === "all" ? "" : value })}>
        <TabsList label={t("list.tabsLabel")} variant="pills">
          <TabsTrigger value="all" count={counts.data?.total}>
            {t("list.all")}
          </TabsTrigger>
          {tabs.map((code) => {
            const status = productStatus.resolve(code, ts);
            return (
              <TabsTrigger key={code} value={code} count={counts.data?.byStatus[code]} tone={status.tone}>
                {status.label}
              </TabsTrigger>
            );
          })}
        </TabsList>

        <TabsContent value={state.status || "all"} className="flex flex-col gap-3">
          <Toolbar
            search={
              <ToolbarSearch
                label={t("list.search")}
                value={searchInput}
                onValueChange={setSearchInput}
                onSubmit={(value) => setState({ search: value.trim() })}
              />
            }
            // Three filters: on the row only where the toolbar is wide enough for them.
            collapseFilters="narrow"
            filters={
              <>
                {filtersByCategory && (
                  <ToolbarFilter
                    label={t("list.columns.category")}
                    hideLabelInline
                    value={state.category}
                    onValueChange={(value) => setState({ category: value })}
                    options={categoryOptions}
                  />
                )}
                <ToolbarFilter
                  label={t("list.columns.stock")}
                  hideLabelInline
                  value={state.stock}
                  onValueChange={(value) => setState({ stock: value as StockLevel | "" })}
                  options={STOCK_OPTIONS.map((option) => {
                    const count = option.value ? counts.data?.byStock[option.value] : undefined;
                    const label = t(`list.stockFilter.${option.label}`);
                    return { value: option.value, label: count === undefined ? label : t("list.optionCount", { label, count }) };
                  })}
                />
                <ToolbarFilter
                  label={t("list.sortBy")}
                  value={`${state.sort}-${state.direction}`}
                  onValueChange={(value) => {
                    const option = SORT_OPTIONS.find((candidate) => candidate.value === value);
                    if (option) setState({ sort: option.sort, direction: option.direction });
                  }}
                  options={SORT_OPTIONS.map((option) => ({ value: option.value, label: t(`list.sort.${option.value}`) }))}
                />
              </>
            }
            activeFilterCount={(state.stock ? 1 : 0) + (state.category ? 1 : 0)}
            onResetFilters={() => setState({ stock: "", category: "", sort: DEFAULT_LIST_STATE.sort, direction: DEFAULT_LIST_STATE.direction })}
            // The size of the catalogue is next to the title: this row counts what a filter leaves.
            count={narrowed ? <ToolbarCount total={page?.total} noun={{ one: t("list.noun.one"), other: t("list.noun.other") }} /> : undefined}
            countAction={
              narrowed ? (
                <Button variant="quiet" size="compact" icon={X} onClick={showAll}>
                  {t("list.showAll")}
                </Button>
              ) : undefined
            }
            view={
              <ButtonGroup label={t("list.view.label")}>
                <IconButton
                  icon={LayoutGrid}
                  label={t("list.view.grid")}
                  variant={view === "grid" ? "primary" : "secondary"}
                  aria-pressed={view === "grid"}
                  onClick={() => setView("grid")}
                />
                <IconButton
                  icon={List}
                  label={t("list.view.list")}
                  variant={view === "list" ? "primary" : "secondary"}
                  aria-pressed={view === "list"}
                  onClick={() => setView("list")}
                />
              </ButtonGroup>
            }
          />

          {view === "grid" ? (
            <ProductGrid
              products={page?.rows ?? []}
              state={loadState}
              refreshing={products.isFetching && loadState === "ready"}
              error={loadError}
              empty={emptyList}
              actions={(product) => productMenu(product, true)}
              pagination={pagination}
            />
          ) : (
            <DataTable
              caption={t("list.title")}
              columns={tableColumns}
              rows={page?.rows ?? []}
              getRowId={(product) => product.id}
              state={loadState}
              refreshing={products.isFetching && loadState === "ready"}
              error={loadError}
              empty={emptyList}
              sort={sort}
              onSortChange={(next) => setState({ sort: SORT_KEY[next.columnId] ?? "created", direction: next.direction })}
              rowActions={(product) => productMenu(product)}
              pagination={pagination}
            />
          )}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("delete.title", { name: toDelete?.name ?? "" })}
        description={t("delete.description")}
        confirmLabel={t("delete.confirm")}
        confirmIcon={Trash2}
        cancelLabel={t("delete.cancel")}
        tone="danger"
        onConfirm={() => (toDelete ? deleteProduct(toDelete) : undefined)}
      />

      {publication.dialog}
    </div>
  );
}
