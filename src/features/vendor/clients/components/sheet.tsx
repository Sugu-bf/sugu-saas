"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, CalendarDays, ChevronDown, ChevronRight, Mail, MapPin, Phone, ReceiptText, ShoppingBag, ShoppingCart, UserRound, Wallet } from "@/components/icons";
import { Avatar, Button, Card, DropdownMenu, DropdownMenuItem, EmptyState, ErrorState, Skeleton, StatusBadge, Tabs, TabsContent, TabsList, TabsTrigger } from "@/design-system";
import type { ClientOrder, ClientSheet as Sheet } from "../contract";
import { useClient } from "../hooks";
import { Amount, CLIENTS, ClientsPage, Figure, KpiGrid, describeFailure, formatDay, formatPhone, formatUnits, isNotFound, useFormatAmount } from "./bits";

const orderPath = (id: string) => `/vendor/orders/${id}`;
const ordersOf = (client: Sheet) => `/vendor/orders?q=${encodeURIComponent(client.phone ?? client.name)}`;

/**
 * The sheet of a customer, opened from the list (`?client=`): who they are,
 * what they ordered in this store, and their last orders. Nothing of what
 * they bought elsewhere.
 */
export function ClientSheet({ id }: { id: string }) {
  const t = useTranslations("vendor.clients");
  const locale = useLocale();
  const day = (value: string | null | undefined) => formatDay(value, locale);
  const params = useSearchParams();
  const { data, isPending, isError, error, refetch, isFetching } = useClient(id);

  // Back to the list as it was filtered.
  const back = new URLSearchParams(params.toString());
  back.delete("client");
  const backHref = back.toString() ? `${CLIENTS}?${back.toString()}` : CLIENTS;

  const backLink = (
    <Link href={backHref} className="inline-flex min-h-8 items-center gap-2 self-start rounded-pill text-label font-medium text-foreground-muted underline-offset-4 hover:text-foreground hover:underline">
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t("sheet.back")}
    </Link>
  );

  if (isPending) {
    return (
      <ClientsPage aria-busy>
        {backLink}
        <h1 className="sr-only">{t("sheet.title")}</h1>
        <Card className="flex items-center gap-4">
          <Skeleton className="size-16 rounded-pill" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-36" />
          </div>
        </Card>
        <KpiGrid label={t("sheet.figures")}>
          {[t("sheet.orders"), t("sheet.spent"), t("sheet.averageBasket"), t("sheet.lastOrder")].map((label) => (
            <Figure key={label} icon={ShoppingBag} label={label} value={undefined} loading />
          ))}
        </KpiGrid>
        <span className="sr-only" role="status">
          {t("sheet.loading")}
        </span>
      </ClientsPage>
    );
  }

  if (isError || !data) {
    return (
      <ClientsPage>
        {backLink}
        <h1 className="text-page-title text-foreground">{t("sheet.title")}</h1>
        <Card>
          {isNotFound(error) ? (
            <EmptyState
              icon={UserRound}
              title={t("sheet.notFound.title")}
              description={t("sheet.notFound.description")}
              action={
                <Button asChild variant="primary">
                  <Link href={backHref}>{t("sheet.notFound.action")}</Link>
                </Button>
              }
            />
          ) : (
            <ErrorState title={t("sheet.unavailable")} description={describeFailure(error, t)} onRetry={() => refetch()} retrying={isFetching} />
          )}
        </Card>
      </ClientsPage>
    );
  }

  const client = data;
  const since = t("sheet.since", { date: day(client.since) });

  const identity = (
    <Card className="flex flex-col gap-3">
      <h2 className="text-section-title text-foreground">{t("sheet.info")}</h2>
      <dl className="flex flex-col divide-y divide-border">
        <Fact icon={UserRound} label={t("sheet.fullName")} value={client.name} />
        <Fact icon={Phone} label={t("sheet.phone")} value={client.phone ? <a href={`tel:${client.phone}`} className="tabular-nums underline-offset-4 hover:underline">{formatPhone(client.phone)}</a> : t("sheet.notProvided")} />
        <Fact icon={Mail} label={t("sheet.email")} value={client.email ? <a href={`mailto:${client.email}`} className="underline-offset-4 [overflow-wrap:anywhere] hover:underline">{client.email}</a> : t("sheet.notProvided")} />
        <Fact icon={MapPin} label={t("sheet.city")} value={client.city ?? t("sheet.notProvidedCity")} hint={client.city ? t("sheet.cityHint") : undefined} />
        <Fact icon={CalendarDays} label={t("sheet.sinceLabel")} value={day(client.since)} hint={client.fromMarketplace ? t("sheet.firstOrderHint") : t("sheet.recordedHint")} />
        <Fact icon={UserRound} label={t("sheet.status")} value={<StatusBadge domain="customerSegment" code={client.segment} />} />
      </dl>
    </Card>
  );

  const history = (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-section-title text-foreground">{t("sheet.history")}</h2>
        {client.recentOrders.length > 0 && (
          <Link href={ordersOf(client)} className="inline-flex min-h-6 items-center text-label font-medium whitespace-nowrap text-primary underline-offset-4 hover:underline">
            {t("sheet.seeAll")}
          </Link>
        )}
      </div>
      {client.recentOrders.length === 0 ? (
        <EmptyState icon={ShoppingBag} title={t("sheet.noOrders.title")} description={t("sheet.noOrders.description")} />
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {client.recentOrders.map((order) => (
            <OrderRow key={order.id} order={order} />
          ))}
        </ul>
      )}
      {client.orders > client.recentOrders.length && <p className="text-meta text-foreground-muted">{t("sheet.lastShown", { count: client.recentOrders.length })}</p>}
    </Card>
  );

  return (
    <ClientsPage>
      {backLink}

      <Card className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Avatar name={client.name} size="xl" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-page-title text-foreground [overflow-wrap:anywhere]">{client.name}</h1>
            <StatusBadge domain="customerSegment" code={client.segment} />
          </div>
          <div className="mt-1 flex flex-col gap-0.5 text-body text-foreground-muted">
            {client.phone && (
              <span className="inline-flex items-center gap-2 tabular-nums">
                <Phone className="size-4 shrink-0" aria-hidden="true" />
                {formatPhone(client.phone)}
              </span>
            )}
            {client.email && (
              <span className="inline-flex min-w-0 items-center gap-2">
                <Mail className="size-4 shrink-0" aria-hidden="true" />
                <span className="[overflow-wrap:anywhere]">{client.email}</span>
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2 max-md:w-full md:items-end">
          <DropdownMenu
            align="end"
            trigger={
              <Button className="max-md:w-full">
                {t("sheet.actions")}
                <ChevronDown className="size-4" aria-hidden="true" />
              </Button>
            }
          >
            <DropdownMenuItem asChild disabled={client.orders === 0}>
              <Link href={ordersOf(client)}>
                <ShoppingBag className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t("sheet.seeOrders")}</span>
              </Link>
            </DropdownMenuItem>
            {client.phone && (
              <DropdownMenuItem asChild>
                <a href={`tel:${client.phone}`}>
                  <Phone className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t("sheet.call")}</span>
                </a>
              </DropdownMenuItem>
            )}
            {client.email && (
              <DropdownMenuItem asChild>
                <a href={`mailto:${client.email}`}>
                  <Mail className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t("sheet.writeEmail")}</span>
                </a>
              </DropdownMenuItem>
            )}
          </DropdownMenu>
          <p className="text-label text-foreground-muted">{since}</p>
        </div>
      </Card>

      <KpiGrid label={t("sheet.figures")}>
        <Figure icon={ShoppingBag} label={t("sheet.orders")} value={formatUnits(client.orders, locale)} />
        <Figure icon={Wallet} label={t("sheet.spent")} value={<Amount francs={client.spent} />} />
        <Figure icon={ShoppingCart} label={t("sheet.averageBasket")} value={client.deliveredOrders > 0 ? <Amount francs={client.averageBasket} /> : "—"} />
        <Figure icon={CalendarDays} label={t("sheet.lastOrder")} value={day(client.lastOrderAt)} />
      </KpiGrid>
      <p className="-mt-2 text-meta text-foreground-muted">{t("sheet.note", { delivered: formatUnits(client.deliveredOrders, locale) })}</p>

      {/* Side by side on a wide screen; two tabs on a phone, as the mock-up draws them. */}
      <div className="hidden gap-4 md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-start">
        {identity}
        {history}
      </div>
      <Tabs defaultValue="overview" className="md:hidden">
        <TabsList label={t("sheet.sections")}>
          <TabsTrigger value="overview">{t("sheet.overview")}</TabsTrigger>
          <TabsTrigger value="orders" count={client.orders}>
            {t("sheet.ordersTab")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview">{identity}</TabsContent>
        <TabsContent value="orders">{history}</TabsContent>
      </Tabs>

      {client.orders > 0 && (
        <Button asChild variant="primary" icon={ReceiptText} className="md:hidden">
          <Link href={ordersOf(client)}>{t("sheet.allOrders")}</Link>
        </Button>
      )}
    </ClientsPage>
  );
}

function Fact({ icon: Icon, label, value, hint }: { icon: typeof Phone; label: string; value: React.ReactNode; hint?: string }) {
  return (
    // A group of a definition list holds its term and its descriptions, nothing between them.
    <div className="relative min-w-0 py-2.5 pl-7 first:pt-0 last:pb-0">
      <dt className="text-label text-foreground-muted">
        <Icon className="absolute left-0 mt-0.5 size-4 text-foreground-subtle" aria-hidden="true" />
        {label}
      </dt>
      <dd className="text-body font-medium text-foreground">{value}</dd>
      {hint && <dd className="text-meta text-foreground-muted">{hint}</dd>}
    </div>
  );
}

function OrderRow({ order }: { order: ClientOrder }) {
  const locale = useLocale();
  const formatFrancs = useFormatAmount();
  return (
    <li>
      <Link href={orderPath(order.id)} className="group flex items-center gap-3 rounded-control py-2.5 outline-offset-2">
        <ShoppingBag className="size-5 shrink-0 text-foreground" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-foreground tabular-nums group-hover:underline">{order.reference}</span>
          <span className="block truncate text-meta text-foreground-muted tabular-nums">
            {formatDay(order.date, locale)} · {formatFrancs(order.amount)}
          </span>
        </span>
        <StatusBadge domain="order" code={order.status} />
        <ChevronRight className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
      </Link>
    </li>
  );
}
