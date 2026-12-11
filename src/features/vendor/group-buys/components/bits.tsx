"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ExternalLink, Truck } from "@/components/icons";
import { Badge, Button, Skeleton, StatusBadge, cn, useFormatFrancs } from "@/design-system";
import { ProductThumb } from "@/features/vendor/catalog/components/product-bits";
import { formatDate, formatNumber } from "@/i18n/format";
import { ApiError } from "@/lib/http/api-error";
import { formatRemaining, remainingUntil, serverNowAt, type GroupBuy, type ServerClock } from "../contract";
import type { GroupBuysT, GroupBuysWords } from "../i18n";

// Pieces of the "Achats groupés" page: a group as a card, its gauge, its
// figures, and the server's clock the countdowns are measured with.

export const GROUP_BUYS = "/vendor/group-buys";
export const GROUP_BUYING_SETTINGS = "/vendor/settings?section=group-buying";
export const PRODUCTS = "/vendor/products";

/** Frame of the page: the Foundation scope, the width of the other vendor pages. */
export function GroupBuysPage({ children, ...props }: { children: ReactNode; "aria-busy"?: boolean }) {
  return (
    <div className="sugu-ui mx-auto flex w-full max-w-[96rem] flex-col gap-4" {...props}>
      {children}
    </div>
  );
}

const DAY: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
const MOMENT: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };

function formatWith(options: Intl.DateTimeFormatOptions, value: string | null, locale: string): string | null {
  return formatDate(value, { locale }, options) || null;
}

const units = (value: number, locale: string) => formatNumber(value, { locale });

/** The words of the page in the current language, for the helpers below. */
export function useGroupBuysWords(): GroupBuysWords {
  const formatFrancs = useFormatFrancs();
  return { t: useTranslations("vendor.groupBuys"), locale: useLocale(), money: (cents: number) => formatFrancs(cents / 100) };
}

// ── The server's clock ──────────────────────────────────────

const TICK_MS = 20_000;

/**
 * The server's "now", moved on every 20 seconds: enough for a countdown in
 * minutes. It starts from the `server_now` of the last page read, so a phone
 * set to the wrong time still counts right. Null before any page.
 */
export function useServerNow(clock: ServerClock | null): number | null {
  const [deviceNow, setDeviceNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setDeviceNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  return clock ? serverNowAt(clock, deviceNow) : null;
}

// ── What a card says ────────────────────────────────────────

interface Fact {
  label: string;
  value: string;
  hint?: string | null;
}

const saving = (group: GroupBuy, t: GroupBuysT, money: GroupBuysWords["money"]) => (group.savingPercent > 0 ? t("facts.saving", { percent: group.savingPercent, price: money(group.baseUnitPrice) }) : null);

/** The price of the group, as its state allows to name it. */
export function priceFact(group: GroupBuy, { t, money }: GroupBuysWords): Fact {
  switch (group.status) {
    case "locked":
    case "finished":
      return { label: t("facts.priceObtained"), value: money(group.lockedUnitPrice ?? group.currentUnitPrice), hint: saving(group, t, money) };
    case "open":
      return { label: t("facts.priceCurrent"), value: money(group.currentUnitPrice), hint: group.currentTierMinQty !== null ? saving(group, t, money) : t("facts.normalNoTier") };
    case "confirming":
      return { label: t("facts.priceProvisional"), value: money(group.lockedUnitPrice ?? group.currentUnitPrice), hint: t("facts.recalculated") };
    case "failed":
      return { label: t("facts.priceGroup"), value: t("facts.notReached"), hint: t("facts.normalPrice", { price: money(group.baseUnitPrice) }) };
    default:
      if (group.lockedUnitPrice !== null) return { label: t("facts.priceObtained"), value: money(group.lockedUnitPrice), hint: saving(group, t, money) };
      return { label: t("facts.priceReached"), value: group.currentTierMinQty !== null ? money(group.currentUnitPrice) : t("facts.noTier") };
  }
}

/** Orders come once the price is obtained: before, there is nothing to count. */
export function ordersFact(group: GroupBuy, { t, locale }: GroupBuysWords): Fact {
  const label = t("facts.orders");
  if (group.status === "open") return { label, value: t("facts.afterClose") };
  if (group.status === "confirming") return { label, value: units(group.orderedCount, locale), hint: t("facts.bigReservations") };
  if (group.grouped) return { label, value: units(group.orderedCount, locale), hint: t("facts.oneOrder") };
  return { label, value: t("facts.orderedOf", { ordered: units(group.orderedCount, locale), members: units(group.membersCount, locale) }) };
}

/** What is left of a running group, measured at the server's "now"; the day a closed one ended. */
export function timeFact(group: GroupBuy, serverNow: number | null, { t, locale }: GroupBuysWords): Fact | null {
  switch (group.status) {
    case "open": {
      if (serverNow === null) return null;
      const left = remainingUntil(group.closesAt, serverNow);
      if (left === null) return null;
      return { label: t("facts.closesIn"), value: formatRemaining(left, t) ?? t("facts.closing"), hint: formatWith(MOMENT, group.closesAt, locale) };
    }
    case "confirming": {
      if (serverNow === null) return null;
      const left = remainingUntil(group.confirmDeadlineAt, serverNow);
      if (left === null) return null;
      return { label: t("facts.confirmLeft"), value: formatRemaining(left, t) ?? t("facts.computing"), hint: formatWith(MOMENT, group.confirmDeadlineAt, locale) };
    }
    case "locked": {
      if (serverNow === null) return null;
      const left = remainingUntil(group.orderDeadlineAt, serverNow);
      if (left === null) return null;
      return { label: t("facts.ordersEndIn"), value: formatRemaining(left, t) ?? t("facts.closing"), hint: formatWith(MOMENT, group.orderDeadlineAt, locale) };
    }
    case "finished": {
      const day = formatWith(DAY, group.orderDeadlineAt, locale);
      return day ? { label: t("facts.ordersClosedOn"), value: day } : null;
    }
    case "failed": {
      const day = formatWith(DAY, group.closesAt, locale);
      return day ? { label: t("facts.closedOn"), value: day } : null;
    }
    default:
      return null;
  }
}

export interface GaugeView {
  value: number;
  max: number;
  /** "Prochain palier : 20", beside the quantity. */
  target: string | null;
  caption: string;
  /** A group that ended without its price: the bar is grey, not orange. */
  muted: boolean;
}

/** The reserved quantity against the next tier; full once a tier is kept. */
export function gaugeOf(group: GroupBuy, { t, locale, money }: GroupBuysWords): GaugeView {
  const reserved = group.reservedQty;
  if (group.nextTier) {
    return {
      value: reserved,
      max: group.nextTier.minQty,
      target: t("gauge.nextTier", { quantity: units(group.nextTier.minQty, locale) }),
      caption: t("gauge.nextCaption", { missing: group.nextTier.missingQty, price: money(group.nextTier.unitPrice) }),
      muted: false,
    };
  }
  if (group.currentTierMinQty !== null) {
    return {
      value: reserved,
      max: Math.max(reserved, 1),
      target: null,
      caption: group.status === "open" ? t("gauge.bestReached") : t("gauge.tierReached", { quantity: group.currentTierMinQty }),
      muted: group.status === "cancelled",
    };
  }
  const first = group.tiers[0]?.minQty ?? null;
  return {
    value: reserved,
    max: Math.max(first ?? reserved, 1),
    target: first !== null ? t("gauge.firstTier", { quantity: units(first, locale) }) : null,
    caption: t("gauge.noTier"),
    muted: group.status !== "open",
  };
}

// ── The card ────────────────────────────────────────────────

function Gauge({ group, words }: { group: GroupBuy; words: GroupBuysWords }) {
  const { t, locale } = words;
  const gauge = gaugeOf(group, words);
  const value = Math.min(gauge.value, gauge.max);
  const percent = Math.round((value / gauge.max) * 100);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className="text-meta text-foreground">
          <span className="text-body font-semibold tabular-nums">{units(group.reservedQty, locale)}</span> {t("gauge.reserved", { count: group.reservedQty })}
        </p>
        {gauge.target && <p className="text-meta text-foreground-muted tabular-nums">{gauge.target}</p>}
      </div>
      <div
        role="progressbar"
        aria-label={t("gauge.label")}
        aria-valuemin={0}
        aria-valuemax={gauge.max}
        aria-valuenow={value}
        aria-valuetext={t("gauge.valueText", { reserved: units(group.reservedQty, locale), max: units(gauge.max, locale) })}
        className="h-2 overflow-hidden rounded-pill bg-surface-hover"
      >
        <span className={cn("block h-full rounded-pill", gauge.muted ? "bg-foreground-subtle" : "bg-brand")} style={{ width: `${percent}%` }} />
      </div>
      <p className="text-meta text-foreground-muted">{gauge.caption}</p>
    </div>
  );
}

function FactItem({ fact }: { fact: Fact }) {
  return (
    <div className="min-w-0">
      <dt className="text-meta text-foreground-muted">{fact.label}</dt>
      <dd className="text-body font-semibold text-foreground tabular-nums">{fact.value}</dd>
      {fact.hint && <dd className="text-meta text-foreground-muted">{fact.hint}</dd>}
    </div>
  );
}

function byline(group: GroupBuy, showStore: boolean, { t, locale }: GroupBuysWords): string {
  const day = formatWith(DAY, group.opensAt, locale);
  const name = group.initiatorName;
  const launched = name ? (day ? t("card.launchedByOn", { name, day }) : t("card.launchedBy", { name })) : day ? t("card.launchedOn", { day }) : null;
  return [launched, group.city, showStore ? group.storeName : null].filter(Boolean).join(" · ");
}

/** One group on the seller's products: what it is at, what it brought, its public page. */
export function GroupBuyCard({ group, serverNow, showStore = false }: { group: GroupBuy; serverNow: number | null; showStore?: boolean }) {
  const headingId = useId();
  const words = useGroupBuysWords();
  const { t, locale } = words;
  const name = group.product?.name ?? t("card.productRemoved");
  const time = timeFact(group, serverNow, words);
  const facts = [{ label: t("card.members"), value: units(group.membersCount, locale) }, ordersFact(group, words), priceFact(group, words), ...(time ? [time] : [])];
  const line = byline(group, showStore, words);

  return (
    <article aria-labelledby={headingId} className="flex h-full min-w-0 flex-col gap-4 rounded-panel border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <ProductThumb src={group.product?.imageUrl ?? null} size="md" />
        <div className="min-w-0 flex-1">
          <h3 id={headingId} className="line-clamp-2 text-body font-semibold break-words text-foreground">
            {name}
          </h3>
          {line && <p className="mt-0.5 text-meta break-words text-foreground-muted">{line}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusBadge domain="groupBuy" code={group.status} />
            {group.grouped && (
              <Badge icon={Truck} title={t("card.groupedTitle")}>
                {t("card.groupedBadge")}
              </Badge>
            )}
          </div>
        </div>
      </div>

      <Gauge group={group} words={words} />

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {facts.map((fact) => (
          <FactItem key={fact.label} fact={fact} />
        ))}
      </dl>

      {group.shareUrl && (
        <div className="mt-auto">
          <Button asChild variant="secondary" size="compact" trailingIcon={ExternalLink} className="w-full sm:w-auto">
            <a href={group.shareUrl} target="_blank" rel="noreferrer">
              {t("card.viewPage")}
              <span className="sr-only"> {t("card.newTab", { name })}</span>
            </a>
          </Button>
        </div>
      )}
    </article>
  );
}

/** The cards while the first page is on its way. */
export function GroupListSkeleton() {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <Skeleton key={index} className={cn("h-72 w-full rounded-panel", index > 0 && "hidden md:block", index > 1 && "md:hidden xl:block")} />
      ))}
    </div>
  );
}

/** What went wrong when a list or the figures could not be read. */
export function describeLoadFailure(error: unknown, t: GroupBuysT): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t("loadFailure.network");
    if (error.status === 403) return t("loadFailure.forbidden");
    if (error.status === 429) return t("loadFailure.throttled");
  }
  return t("loadFailure.generic");
}
