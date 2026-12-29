import type { useTranslations } from "next-intl";
import type { Tone } from "@/design-system";
import { formatDate, formatNumber } from "@/i18n/format";
import { runtimeLocale } from "@/lib/i18n/runtime";
import type { PeriodKey } from "@/features/insights/contract";
import type { BoardStockItem, BoardTasks, DashboardBoard, OnboardingStepKey } from "./contract";

/** Translator of `vendor.dashboard` (from `useTranslations` or `getTranslations`). */
export type DashboardT = ReturnType<typeof useTranslations<"vendor.dashboard">>;

// What the dashboard says, read from the board the server answered. Pure:
// every sentence, link and tone below is tested without a screen.

/** "245 000": a plain no-break space between thousands, as on the mock-up (the narrow one barely shows in the font). */
const NO_BREAK = String.fromCharCode(0xa0);
const NARROW_NO_BREAK = new RegExp(String.fromCharCode(0x202f), "g");
export const formatUnits = (value: number, locale: string = runtimeLocale()) => formatNumber(value, { locale }).replace(NARROW_NO_BREAK, NO_BREAK);
/** "245 000 F", as on the mock-up. */
export const formatFrancs = (value: number, locale: string = runtimeLocale()) => `${formatUnits(value, locale)}${NO_BREAK}F`;

// ── Routes ──────────────────────────────────────────────────

export const ROUTES = {
  orders: "/vendor/orders",
  ordersToConfirm: "/vendor/orders?status=pending",
  ordersToPrepare: "/vendor/orders?status=confirmed",
  order: (id: string) => `/vendor/orders/${encodeURIComponent(id)}`,
  products: "/vendor/products",
  newSale: "/vendor/orders/new",
  newProduct: "/vendor/products/new",
  product: (id: string) => `/vendor/products/${encodeURIComponent(id)}`,
  lowStock: "/vendor/products?stock=low_stock",
  outOfStock: "/vendor/inventory?level=out_of_stock",
  messages: "/vendor/messages",
  tickets: "/vendor/tickets",
  ticket: (id: string) => `/vendor/tickets?ticket=${encodeURIComponent(id)}`,
  statistics: "/vendor/statistics",
  marketing: "/vendor/marketing",
  promotions: "/vendor/marketing?onglet=promotions",
  profile: "/vendor/settings?section=profile",
} as const;

/** The store on the marketplace, when it shows it. */
export function storefrontUrl(marketplace: string, store: DashboardBoard["store"]): string | null {
  if (!store?.isPublic || !store.slug) return null;
  return `${marketplace.replace(/\/+$/, "")}/store/${encodeURIComponent(store.slug)}`;
}

// ── What waits for the seller ───────────────────────────────

export type PriorityKind = "orders" | "stock" | "messages" | "tickets";

export interface Priority {
  kind: PriorityKind;
  /** "5 commandes à préparer", in the language of `t`. */
  title: string;
  /** "Voir les commandes". */
  action: string;
  href: string;
  /** `danger`: it cannot wait (an order unconfirmed for a day, a product out of stock). */
  tone: "danger" | "attention";
}

/** An order waits for its confirmation for a day: the buyer is waiting too. */
export const LATE_CONFIRMATION_HOURS = 24;

/**
 * The cards of "À faire maintenant", only those with something to do, in
 * the order of the mock-up. Each count is the one of the page it opens. The
 * only product out of stock is named, and its card opens it.
 */
export function priorities(tasks: BoardTasks, t: DashboardT, now: Date = new Date(), stockWatch: BoardStockItem[] = []): Priority[] {
  const list: Priority[] = [];

  if (tasks.toConfirm > 0) {
    const oldest = tasks.oldestPendingAt ? new Date(tasks.oldestPendingAt).getTime() : NaN;
    const late = Number.isFinite(oldest) && now.getTime() - oldest >= LATE_CONFIRMATION_HOURS * 3_600_000;
    list.push({ kind: "orders", title: t("priorities.toConfirm", { count: tasks.toConfirm }), action: t("priorities.actions.orders"), href: ROUTES.ordersToConfirm, tone: late ? "danger" : "attention" });
  } else if (tasks.toPrepare > 0) {
    list.push({ kind: "orders", title: t("priorities.toPrepare", { count: tasks.toPrepare }), action: t("priorities.actions.orders"), href: ROUTES.ordersToPrepare, tone: "attention" });
  }

  const onlyOut = tasks.outOfStock === 1 ? stockWatch.find((item) => item.level === "out_of_stock") : undefined;
  if (onlyOut) {
    list.push({ kind: "stock", title: t("priorities.outOfStockNamed", { name: onlyOut.name }), action: t("priorities.actions.restock"), href: ROUTES.product(onlyOut.productId), tone: "danger" });
  } else if (tasks.outOfStock > 0) {
    list.push({ kind: "stock", title: t("priorities.outOfStock", { count: tasks.outOfStock }), action: t("priorities.actions.stock"), href: ROUTES.outOfStock, tone: "danger" });
  } else if (tasks.lowStock > 0) {
    list.push({ kind: "stock", title: t("priorities.lowStock", { count: tasks.lowStock }), action: t("priorities.actions.catalog"), href: ROUTES.lowStock, tone: "attention" });
  }

  if (tasks.unreadMessages > 0) {
    list.push({ kind: "messages", title: t("priorities.unreadMessages", { count: tasks.unreadMessages }), action: t("priorities.actions.messages"), href: ROUTES.messages, tone: "attention" });
  }

  if (tasks.ticketsAwaiting > 0) {
    list.push({
      kind: "tickets",
      title: t("priorities.tickets", { count: tasks.ticketsAwaiting }),
      action: t("priorities.actions.support"),
      href: tasks.ticketId ? ROUTES.ticket(tasks.ticketId) : ROUTES.tickets,
      tone: "attention",
    });
  }

  return list;
}

/** Something cannot wait: an order unconfirmed for a day, or a product out of stock (the `danger` cards of `priorities`). */
function urgent(tasks: BoardTasks, now: Date): boolean {
  if (tasks.outOfStock > 0) return true;
  if (tasks.toConfirm <= 0) return false;
  const oldest = tasks.oldestPendingAt ? new Date(tasks.oldestPendingAt).getTime() : NaN;
  return Number.isFinite(oldest) && now.getTime() - oldest >= LATE_CONFIRMATION_HOURS * 3_600_000;
}

// ── The state of the page ───────────────────────────────────

export type BoardState = "new" | "alerts" | "active";

/**
 * - `new`: the store has never received an order; the page guides its first steps.
 * - `alerts`: something cannot wait (a late order, a product out of stock).
 * - `active`: the store sells, nothing is urgent.
 */
export function boardState(board: Pick<DashboardBoard, "hasOrders" | "tasks">, now: Date = new Date()): BoardState {
  if (!board.hasOrders) return "new";
  return urgent(board.tasks, now) ? "alerts" : "active";
}

/**
 * The middle column: the products to restock when one is out, else what sold
 * best. A single product to watch is already said by its card at the top, so
 * it never gets a list of its own; with nothing sold either, there is no
 * column.
 */
export function productsColumn(board: Pick<DashboardBoard, "topProducts" | "stockWatch" | "tasks">): "alerts" | "top" | null {
  const several = board.stockWatch.length > 1;
  if (several && (board.tasks.outOfStock > 0 || board.topProducts.length === 0)) return "alerts";
  return board.topProducts.length > 0 ? "top" : null;
}

// ── Sales of the period ─────────────────────────────────────

/** Nothing was sold nor ordered: the chart would be a flat line. */
export const isQuietPeriod = (kpis: Pick<DashboardBoard["kpis"], "revenue" | "orders">) => kpis.revenue.value === 0 && kpis.orders.value === 0;

/** The period as the messages name it: a custom one has no name of its own. */
export type PeriodName = PeriodKey | "custom";

// ── Orders ──────────────────────────────────────────────────

const ORDER_TONES: Record<string, Tone> = {
  pending: "warning",
  awaiting_payment: "warning",
  confirmed: "warning",
  processing: "info",
  packed: "info",
  shipped: "info",
  delivered: "success",
  canceled: "neutral",
  cancelled: "neutral",
  returned: "neutral",
  failed: "danger",
};

/** The status of a recent order, in the words of the mock-up. */
export function orderPill(status: string, t: DashboardT): { label: string; tone: Tone } {
  const tone = ORDER_TONES[status];
  if (!tone) return { label: t("orderPills.unknown"), tone: "neutral" };
  return { label: t(`orderPills.${status as "pending"}`), tone };
}

/** "À l'instant", "Il y a 5 min", "Il y a 2 h", "Il y a 3 j", then the date. */
export function timeAgo(iso: string, t: DashboardT, locale: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const minutes = Math.max(0, Math.floor((now.getTime() - then) / 60_000));
  if (minutes < 1) return t("timeAgo.now");
  if (minutes < 60) return t("timeAgo.minutes", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("timeAgo.hours", { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t("timeAgo.days", { count: days });
  return formatDate(then, { locale }, { day: "numeric", month: "short", year: "numeric" });
}

// ── Stock ───────────────────────────────────────────────────

export const stockPill = (item: Pick<BoardStockItem, "level">, t: DashboardT) =>
  item.level === "out_of_stock" ? { label: t("stock.out"), tone: "danger" as Tone } : { label: t("stock.low"), tone: "warning" as Tone };

export const stockLeft = (stock: number, t: DashboardT) => t("stock.left", { count: Math.max(0, stock) });

// ── Sales chart ─────────────────────────────────────────────

export type ChartMetric = "revenue" | "orders";

const weekday = (date: Date, locale: string) => {
  const name = formatDate(date, { locale, timeZone: "UTC" }, { weekday: "short" }).replace(".", "");
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
};

/** "Lun 12" for a week, "12 oct." beyond. */
export function chartDay(day: string, days: number, locale: string = runtimeLocale()): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  if (days > 7) return formatDate(date, { locale, timeZone: "UTC" }, { day: "numeric", month: "short" });
  return `${weekday(date, locale)} ${date.getUTCDate()}`;
}

/** "Lun" for a week on a phone, "12/10" beyond. */
export function chartDayCompact(day: string, days: number, locale: string = runtimeLocale()): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  if (days > 7) return formatDate(date, { locale, timeZone: "UTC" }, { day: "numeric", month: "numeric" });
  return weekday(date, locale);
}

// ── First steps ─────────────────────────────────────────────

export interface StepDefinition {
  href: string;
}

/** Where each first step is done; its words are `onboarding.steps.<key>`. */
export const STEP_DEFINITIONS: Record<Exclude<OnboardingStepKey, "publish">, StepDefinition> = {
  profile: { href: ROUTES.profile },
  product: { href: ROUTES.newProduct },
  delivery: { href: ROUTES.profile },
};

/** The step to do now: the first one not done. */
export const currentStep = (steps: DashboardBoard["onboarding"]["steps"]) => steps.find((step) => !step.done)?.key ?? null;
