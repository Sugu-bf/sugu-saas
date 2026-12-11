import { useTranslations } from "next-intl";
import { Badge, StatusBadge, cn } from "@/design-system";
import { Store } from "@/components/icons";
import { formatDate } from "@/i18n/format";
import type { OrdersT } from "../i18n";

const DATE_TIME: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
};

function parse(iso: string | null): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Under the name of an article: what to prepare exactly, « Taille : M · Réf. TS-M » (UAT-015). */
export function articleDetail(item: { variant: string | null; sku?: string | null }, t: OrdersT): string | null {
  const parts = [item.variant, item.sku ? t("detail.articleReference", { sku: item.sku }) : null].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** "08 oct. 2026, 09:30", or a dash when the backend sent no usable date. */
export function formatOrderDateTime(iso: string | null, locale = "fr"): string {
  const date = parse(iso);
  return date ? formatDate(date, { locale }, DATE_TIME) : "—";
}

const DAY_TIME: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" };

/** Compact form for table cells: the year only when it is not the current one. */
export function formatOrderDateShort(iso: string | null, locale = "fr", now: Date = new Date()): string {
  const date = parse(iso);
  if (!date) return "—";
  return formatDate(date, { locale }, date.getFullYear() === now.getFullYear() ? DAY_TIME : DATE_TIME);
}

/** What to call an order when the backend gave it no number. */
export function orderLabel(reference: string | null, t: OrdersT): string {
  return reference ?? t("bits.noNumber");
}

/**
 * Step of the COD Mixte flow (`Order::getCurrentCodStep`), worded for the
 * seller. An unknown step yields nothing rather than a guess.
 */
const COD_STEPS = [
  "awaiting_vendor",
  "awaiting_negotiation",
  "awaiting_delivery_payment",
  "awaiting_pickup",
  "awaiting_inspection",
  "awaiting_product_payment",
  "awaiting_code",
  "completed",
] as const;
type CodStep = (typeof COD_STEPS)[number];

export function codStepLabel(step: string | null, t: OrdersT): string | null {
  return step && (COD_STEPS as readonly string[]).includes(step) ? t(`codStep.${step as CodStep}`) : null;
}

export interface OrderPaymentProps {
  paymentStatus: string | null;
  codFlow: "mixte" | "legacy" | null;
  codStep: string | null;
  className?: string;
}

/**
 * Payment situation of an order: the status badge, then how the money is
 * collected when it is cash on delivery. Kept apart from the order status:
 * a shipped order can still be unpaid.
 */
export function OrderPayment({ paymentStatus, codFlow, codStep, className }: OrderPaymentProps) {
  const t = useTranslations("vendorOrders");
  const step = codFlow === "mixte" ? codStepLabel(codStep, t) : null;
  return (
    <span className={cn("inline-flex flex-col items-start gap-1", className)}>
      <StatusBadge domain="orderPayment" code={paymentStatus} />
      {codFlow === "mixte" && (
        <span className="text-meta text-foreground-muted">
          {t("bits.twoStepPayment")}{step ? ` · ${step}` : ""}
        </span>
      )}
      {codFlow === "legacy" && <span className="text-meta text-foreground-muted">{t("bits.cashOnDelivery")}</span>}
    </span>
  );
}

/** Marks a manual sale among marketplace orders. */
export function DirectSaleBadge() {
  const t = useTranslations("vendorOrders");
  return (
    <Badge tone="neutral" icon={Store}>
      {t("bits.directSale")}
    </Badge>
  );
}
