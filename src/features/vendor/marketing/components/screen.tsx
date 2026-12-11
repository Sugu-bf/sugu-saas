"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BadgePercent, CalendarClock, CheckCircle2, Clock, MoreHorizontal, PackageSearch, Pencil, Power, PowerOff, ShoppingBag, Tag, TicketPercent, Trash2 } from "@/components/icons";
import { toast } from "sonner";
import { Alert, Button, Card, ConfirmDialog, DataTable, DropdownMenu, DropdownMenuItem, ErrorState, IconButton, PageHeader, Skeleton, StatusBadge, Tabs, TabsContent, TabsList, TabsTrigger, type DataTableColumn } from "@/design-system";
import { Figure, KpiGrid } from "@/features/vendor/clients/components/bits";
import { ProductThumb } from "@/features/vendor/catalog/components/product-bits";
import type { Coupon, MarketingBoard, Promotion } from "../contract";
import { useMarketing, useMarketingCommand } from "../hooks";
import { MARKETING, MarketingPage, TypeBadge, describeChangeFailure, describeLoadFailure, useMarketingWords } from "./bits";
import { CouponDialog } from "./coupon-dialog";
import { PromotionDialog } from "./promotion-dialog";

type Tab = "codes" | "promotions";

/**
 * `/vendor/marketing`: the promotional codes and the product promotions of
 * the store, two tabs of one page (`?onglet=promotions`).
 */
export function MarketingScreen() {
  const { t, units: formatUnits, money: formatFrancs, period: formatPeriod, reduction: formatReduction } = useMarketingWords();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab: Tab = params.get("onglet") === "promotions" ? "promotions" : "codes";

  const { data, isPending, isError, error, refetch, isFetching } = useMarketing();
  const command = useMarketingCommand();
  const [creatingCoupon, setCreatingCoupon] = useState(false);
  const [promotionForm, setPromotionForm] = useState<{ editing: Promotion | null } | null>(null);
  const [removing, setRemoving] = useState<Promotion | null>(null);
  // The row a change was asked for, while the server answers.
  const busy = command.isPending && "id" in command.variables ? command.variables.id : null;

  const setTab = (next: string) => router.replace(next === "promotions" ? `${pathname}?onglet=promotions` : pathname, { scroll: false });

  const change = (variables: Parameters<typeof command.mutate>[0], done: string) =>
    command.mutate(variables, {
      onSuccess: () => toast.success(done),
      onError: (failure) => toast.error(describeChangeFailure(failure, t).message),
    });

  const couponColumns: DataTableColumn<Coupon>[] = [
    { id: "code", header: t("columns.code"), mobile: "title", cell: (row) => <span className="font-semibold whitespace-nowrap text-foreground tabular-nums">{row.code}</span> },
    { id: "type", header: t("columns.type"), mobile: "field", cell: (row) => <TypeBadge type={row.type} /> },
    { id: "reduction", header: t("columns.reduction"), mobile: "subtitle", cell: (row) => <span className="font-semibold whitespace-nowrap text-primary tabular-nums">{formatReduction(row.type, row.value)}</span> },
    { id: "conditions", header: t("columns.conditions"), mobile: "field", cell: (row) => <Conditions coupon={row} /> },
    {
      id: "uses",
      header: t("columns.uses"),
      mobile: "field",
      cell: (row) => (
        <span className="whitespace-nowrap tabular-nums">
          <span className="font-semibold text-foreground">{formatUnits(row.redemptions)}</span>
          {row.usageLimit !== null && <span className="text-foreground-muted"> / {formatUnits(row.usageLimit)}</span>}
        </span>
      ),
    },
    { id: "status", header: t("columns.status"), mobile: "badge", cell: (row) => <StatusBadge domain="discount" code={row.status} /> },
    { id: "period", header: t("columns.period"), mobile: "field", cell: (row) => <span className="whitespace-nowrap tabular-nums">{formatPeriod(row.startsAt, row.endsAt)}</span> },
  ];

  const promotionColumns: DataTableColumn<Promotion>[] = [
    {
      id: "product",
      header: t("columns.product"),
      mobile: "title",
      cell: (row) => (
        <span className="flex min-w-0 items-center gap-3">
          <ProductThumb src={row.product.image} />
          <span className="min-w-0">
            <span className="block truncate font-medium text-foreground">{row.product.name}</span>
            {row.product.sku && <span className="block truncate text-meta text-foreground-muted tabular-nums">{row.product.sku}</span>}
          </span>
        </span>
      ),
    },
    { id: "price", header: t("columns.currentPrice"), numeric: true, mobile: "field", cell: (row) => formatFrancs(row.product.price) },
    { id: "promoPrice", header: t("columns.promoPrice"), numeric: true, mobile: "subtitle", cell: (row) => <span className="font-semibold text-foreground">{formatFrancs(row.promoPrice)}</span> },
    { id: "reduction", header: t("columns.reduction"), mobile: "field", cell: (row) => <span className="font-semibold whitespace-nowrap text-primary tabular-nums">{t("percentOff", { value: formatUnits(row.discountPercent) })}</span> },
    {
      id: "status",
      header: t("columns.status"),
      mobile: "badge",
      cell: (row) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <StatusBadge domain="discount" code={row.status} />
          {/* A promotion on a product that is no longer on sale shows nowhere. */}
          {row.product.status !== "active" && <StatusBadge domain="product" code={row.product.status} />}
        </span>
      ),
    },
    { id: "period", header: t("columns.period"), mobile: "field", cell: (row) => <span className="whitespace-nowrap tabular-nums">{formatPeriod(row.startsAt, row.endsAt)}</span> },
  ];

  const header = (
    <PageHeader
      title={t("header.title")}
      description={t("header.description")}
      primaryAction={
        tab === "codes"
          ? { label: t("header.createCode"), icon: TicketPercent, onSelect: () => setCreatingCoupon(true) }
          : { label: t("header.createPromotion"), icon: BadgePercent, onSelect: () => setPromotionForm({ editing: null }) }
      }
    />
  );

  if (isPending) {
    return (
      <MarketingPage aria-busy>
        {header}
        <Skeleton className="h-10 w-72 max-w-full" />
        <Skeleton className="h-24 w-full rounded-panel" />
        <Skeleton className="h-72 w-full rounded-panel" />
        <span className="sr-only" role="status">
          {t("loading")}
        </span>
      </MarketingPage>
    );
  }

  if (isError || !data) {
    return (
      <MarketingPage>
        {header}
        <Card>
          <ErrorState title={t("unavailable")} description={describeLoadFailure(error, t)} onRetry={() => refetch()} retrying={isFetching} />
        </Card>
      </MarketingPage>
    );
  }

  const { summary } = data;

  return (
    <MarketingPage>
      {header}

      {/* SUGU no longer pays for the reductions a seller creates: the seller is told before creating one. */}
      <Alert tone="info" title={t("charge.title")}>
        {t("charge.body")}
      </Alert>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList label={t("tabs.label")}>
          <TabsTrigger value="codes" count={summary.coupons.total}>
            {t("tabs.codes")}
          </TabsTrigger>
          <TabsTrigger value="promotions" count={summary.promotions.total}>
            {t("tabs.promotions")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="codes" className="flex flex-col gap-4">
          <KpiGrid label={t("kpis.codesLabel")}>
            <Figure icon={CheckCircle2} label={t("kpis.activeCodes")} value={formatUnits(summary.coupons.active)} />
            <Figure icon={CalendarClock} label={t("kpis.upcoming")} value={formatUnits(summary.coupons.scheduled)} />
            <Figure icon={Clock} label={t("kpis.expiredCodes")} value={formatUnits(summary.coupons.expired)} />
            <Figure icon={ShoppingBag} label={t("kpis.totalUses")} value={formatUnits(summary.coupons.redemptions)} />
          </KpiGrid>

          <CouponNotes board={data} />

          <DataTable
            caption={t("tabs.codes")}
            columns={couponColumns}
            rows={data.couponList}
            getRowId={(row) => row.id}
            refreshing={isFetching}
            rowActionsLabel={t("actions.label")}
            rowActions={(row) => {
              // A code is switched off, or back on while its dates still allow it.
              const canSwitch = row.isActive ? row.status !== "expired" : true;
              return (
                <DropdownMenu trigger={<IconButton icon={MoreHorizontal} label={t("actions.forCode", { code: row.code })} loading={busy === row.id} />}>
                  <DropdownMenuItem
                    icon={row.isActive ? PowerOff : Power}
                    disabled={!canSwitch || command.isPending}
                    onSelect={() => change({ type: "toggle-coupon", id: row.id }, t(row.isActive ? "toasts.codeOff" : "toasts.codeOn", { code: row.code }))}
                  >
                    {row.isActive ? t("actions.deactivate") : t("actions.reactivate")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    icon={Tag}
                    onSelect={() => {
                      void navigator.clipboard?.writeText(row.code).then(
                        () => toast.success(t("toasts.codeCopied", { code: row.code })),
                        () => toast.error(t("toasts.copyFailed")),
                      );
                    }}
                  >
                    {t("actions.copyCode")}
                  </DropdownMenuItem>
                </DropdownMenu>
              );
            }}
            empty={{
              icon: TicketPercent,
              title: t("empty.codesTitle"),
              description: t("empty.codesDescription"),
              action: (
                <Button variant="primary" icon={TicketPercent} onClick={() => setCreatingCoupon(true)}>
                  {t("header.createCode")}
                </Button>
              ),
            }}
          />
        </TabsContent>

        <TabsContent value="promotions" className="flex flex-col gap-4">
          <KpiGrid label={t("kpis.promotionsLabel")}>
            <Figure icon={BadgePercent} label={t("kpis.productsOnPromotion")} value={formatUnits(summary.promotions.total)} />
            <Figure icon={CheckCircle2} label={t("kpis.activePromotions")} value={formatUnits(summary.promotions.active)} />
            <Figure icon={CalendarClock} label={t("kpis.upcoming")} value={formatUnits(summary.promotions.scheduled)} />
            <Figure icon={Clock} label={t("kpis.expiredPromotions")} value={formatUnits(summary.promotions.expired)} />
          </KpiGrid>

          {summary.promotions.savings > 0 && (
            <p className="text-meta text-foreground-muted">
              {t("promotionSavings", { amount: formatFrancs(summary.promotions.savings), orders: summary.promotions.orders })}
            </p>
          )}

          <DataTable
            caption={t("tabs.promotions")}
            columns={promotionColumns}
            rows={data.promotionList}
            getRowId={(row) => row.id}
            refreshing={isFetching}
            rowActionsLabel={t("actions.label")}
            rowActions={(row) => (
              <DropdownMenu trigger={<IconButton icon={MoreHorizontal} label={t("actions.forPromotion", { name: row.product.name })} loading={busy === row.id} />}>
                <DropdownMenuItem icon={Pencil} disabled={command.isPending} onSelect={() => setPromotionForm({ editing: row })}>
                  {t("actions.edit")}
                </DropdownMenuItem>
                {row.isActive ? (
                  <DropdownMenuItem icon={PowerOff} disabled={command.isPending} onSelect={() => change({ type: "switch-promotion", id: row.id, active: false }, t("toasts.promotionOff", { name: row.product.name }))}>
                    {t("actions.deactivate")}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem icon={Power} disabled={command.isPending} onSelect={() => change({ type: "switch-promotion", id: row.id, active: true }, t("toasts.promotionOn", { name: row.product.name }))}>
                    {t("actions.reactivate")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild>
                  <Link href={`/vendor/products/${row.product.id}`}>
                    <PackageSearch className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t("actions.openProduct")}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem icon={Trash2} tone="danger" disabled={command.isPending} onSelect={() => setRemoving(row)}>
                  {t("actions.delete")}
                </DropdownMenuItem>
              </DropdownMenu>
            )}
            empty={{
              icon: BadgePercent,
              title: t("empty.promotionsTitle"),
              description: t("empty.promotionsDescription"),
              action: (
                <Button variant="primary" icon={BadgePercent} onClick={() => setPromotionForm({ editing: null })}>
                  {t("header.createPromotion")}
                </Button>
              ),
            }}
          />
        </TabsContent>
      </Tabs>

      {summary.truncated && <Alert tone="info" title={t("truncated")} />}

      <CouponDialog open={creatingCoupon} onOpenChange={setCreatingCoupon} />
      <PromotionDialog open={promotionForm !== null} editing={promotionForm?.editing ?? null} onOpenChange={(open) => !open && setPromotionForm(null)} />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("remove.title")}
        description={removing ? t("remove.description", { name: removing.product.name, price: formatFrancs(removing.product.price) }) : ""}
        confirmLabel={t("remove.confirm")}
        confirmIcon={Trash2}
        tone="danger"
        onConfirm={async () => {
          if (!removing) return;
          try {
            await command.mutateAsync({ type: "delete-promotion", id: removing.id });
            toast.success(t("toasts.promotionDeleted", { name: removing.product.name }));
          } catch (failure) {
            toast.error(describeChangeFailure(failure, t).message);
          } finally {
            setRemoving(null);
          }
        }}
      />
    </MarketingPage>
  );
}

/** The conditions of a code, each on its own short line. */
function Conditions({ coupon }: { coupon: Coupon }) {
  const { t, money: formatFrancs } = useMarketingWords();
  const lines = [coupon.minSubtotal ? t("conditions.minimum", { amount: formatFrancs(coupon.minSubtotal) }) : t("conditions.noMinimum")];
  if (coupon.perCustomerLimit) lines.push(t("conditions.perCustomer", { count: coupon.perCustomerLimit }));
  return (
    <span className="flex flex-col text-foreground">
      <span className="whitespace-nowrap tabular-nums">{lines[0]}</span>
      {lines[1] && <span className="text-meta whitespace-nowrap text-foreground-muted">{lines[1]}</span>}
    </span>
  );
}

/** What a seller must know about the codes before counting on them. */
function CouponNotes({ board }: { board: MarketingBoard }) {
  const { t, money: formatFrancs } = useMarketingWords();
  const ignored = board.couponList.filter((coupon) => !coupon.appliedAtCheckout);
  return (
    <>
      {ignored.length > 0 && (
        <Alert tone="warning" title={ignored.length === 1 ? t("notApplied.one", { code: ignored[0].code }) : t("notApplied.many", { count: ignored.length })}>
          {t("notApplied.body")}
        </Alert>
      )}
      {board.summary.coupons.savings > 0 && <p className="text-meta text-foreground-muted">{t("couponSavings", { amount: formatFrancs(board.summary.coupons.savings) })}</p>}
    </>
  );
}

/** What the page shows before its screen has read the address. */
export function MarketingLoading() {
  return (
    <div className="sugu-ui mx-auto flex w-full max-w-[96rem] flex-col gap-4" aria-busy="true">
      <Skeleton className="h-9 w-64 max-w-full" />
      <Skeleton className="h-10 w-72 max-w-full" />
      <Skeleton className="h-24 w-full rounded-panel" />
      <Skeleton className="h-72 w-full rounded-panel" />
    </div>
  );
}

export { MARKETING };
