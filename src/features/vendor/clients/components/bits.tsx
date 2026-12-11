"use client";

import type { ReactNode } from "react";
import type { useTranslations } from "next-intl";
import type { AppIcon } from "@/components/icons";
import { ChevronRight } from "@/components/icons";
import { Avatar, Skeleton, cn, useFormatFrancs, useMoneyParts } from "@/design-system";
import { formatDate, formatNumber } from "@/i18n/format";
import { ApiError } from "@/lib/http/api-error";
import { runtimeLocale } from "@/lib/i18n/runtime";
import type { Client } from "../contract";

// Pieces the Clients screens share. They follow their mock-up
// (docs/captures/references/v7-clients-marketing-stats-planche-1.png) on
// Foundation: figures without a tinted tile, pills for buttons and badges.

export const CLIENTS = "/vendor/clients";
export const clientPath = (id: string, from?: string) => {
  const params = new URLSearchParams(from ?? "");
  params.set("client", id);
  return `${CLIENTS}?${params.toString()}`;
};

/** Frame of a Clients page: the Foundation scope, and the width its table needs. */
export function ClientsPage({ children, ...props }: { children: ReactNode; "aria-busy"?: boolean }) {
  return (
    <div className="sugu-ui mx-auto flex w-full max-w-[96rem] flex-col gap-4" {...props}>
      {children}
    </div>
  );
}

// ── Words and numbers ───────────────────────────────────────

/** Translator of `vendor.clients` (from `useTranslations` or `getTranslations`). */
export type ClientsT = ReturnType<typeof useTranslations<"vendor.clients">>;

/** A count, in the language of the screen (`locale` from `useLocale()`; the page's language otherwise). */
export const formatUnits = (value: number, locale: string = runtimeLocale()) => formatNumber(value, { locale });
/** Amounts in the display currency of the account (FCFA, or the indicative equivalent). */
export const useFormatAmount = (): ((value: number) => string) => useFormatFrancs();
/** A count and its noun, for callers that bring their own words. */
export const plural = (count: number, one: string, other: string) => `${formatUnits(count)} ${count > 1 ? other : one}`;

export function formatDay(value: string | null | undefined, locale: string = runtimeLocale()): string {
  if (!value) return "—";
  return formatDate(value, { locale }, { day: "numeric", month: "short", year: "numeric" }) || "—";
}

/** `+226 70 12 34 56`: a number a person can read; anything else is left as it is. */
export function formatPhone(phone: string | null): string {
  if (!phone) return "";
  const match = /^(\+\d{3})(\d{8})$/.exec(phone);
  return match ? `${match[1]} ${match[2].replace(/(\d{2})(?=\d)/g, "$1 ")}` : phone;
}

/** What went wrong, in words a seller can act on; `export` when the list was being exported. */
export function describeFailure(error: unknown, t: ClientsT, action: "load" | "export" = "load"): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t("failure.offline");
    if (error.status === 404) return t("failure.noStore");
    if (error.status === 429) return t("failure.tooMany");
  }
  return action === "export" ? t("failure.exportFailed") : t("failure.loadFailed");
}

export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;

// ── Cells ───────────────────────────────────────────────────

/** A customer in a row: initials, name, and the number under it. */
export function ClientCell({ client }: { client: Pick<Client, "name" | "phone" | "email"> }) {
  const second = formatPhone(client.phone) || client.email;
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={client.name} size="lg" />
      <span className="min-w-0">
        <span className="block truncate font-medium text-foreground">{client.name}</span>
        {second && <span className="block truncate text-meta text-foreground-muted tabular-nums">{second}</span>}
      </span>
    </span>
  );
}

// ── Key figures ─────────────────────────────────────────────

/**
 * An amount as a key figure: the number is never cut, and in a narrow card
 * its unit goes under it whole, never "F" on one line and "CFA" on the next.
 */
export function Amount({ francs }: { francs: number }) {
  const { value, unit } = useMoneyParts()(francs);
  return (
    <>
      <span className="whitespace-nowrap">{value}</span>
      {unit && (
        <>
          {" "}
          <span className="text-body font-semibold whitespace-nowrap text-foreground-muted">{unit}</span>
        </>
      )}
    </>
  );
}

/** Row of key figures: two a row on a phone, never a row to scroll sideways. */
export function KpiGrid({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
      {children}
    </section>
  );
}

/**
 * A figure of the mock-up: the icon on the left, the figure, its label. The
 * icon stays plain: colour is kept for statuses. With `onSelect` the card
 * filters the list it counts; `trend` is a line under the label, for a
 * comparison the server computed.
 */
export function Figure({ icon: Icon, label, value, hint, trend, onSelect, pressed = false, loading = false }: { icon: AppIcon; label: string; value: ReactNode | undefined; hint?: string; trend?: ReactNode; onSelect?: () => void; pressed?: boolean; loading?: boolean }) {
  const labelClass = "block text-left text-label text-foreground-muted";
  return (
    // The card measures itself: narrow (a phone, four across on a tablet) its icon goes above the figure, which then has the whole width.
    <div
      data-pressed={pressed || undefined}
      className={cn(
        "@container relative min-w-0 rounded-panel border border-border bg-surface p-3 md:p-4",
        onSelect && "transition-colors duration-100 hover:border-border-strong data-[pressed]:border-primary data-[pressed]:bg-brand-subtle",
        onSelect && "has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-offset-2 has-[button:focus-visible]:outline-focus-ring",
      )}
    >
      <div className="flex h-full min-w-0 flex-col gap-2 @[13rem]:flex-row @[13rem]:items-center @[13rem]:gap-4">
        <Icon className="size-5 shrink-0 text-foreground @[13rem]:size-7" strokeWidth={1.75} aria-hidden="true" />
        <div className="flex min-w-0 flex-1 flex-col-reverse">
          {trend && !loading && <span className="mt-0.5 block text-meta text-foreground-muted">{trend}</span>}
          {onSelect ? (
            <button type="button" aria-pressed={pressed} onClick={onSelect} className={cn(labelClass, "outline-none after:absolute after:inset-0 after:rounded-panel focus-visible:outline-none")}>
              {label}
              {hint && <span className="sr-only">, {hint}</span>}
            </button>
          ) : (
            <span className={labelClass}>{label}</span>
          )}
          {loading || value === undefined ? <Skeleton className="mb-1 h-7 w-14" /> : <span className="block min-w-0 text-kpi text-foreground tabular-nums">{value}</span>}
        </div>
        {onSelect && <ChevronRight className="size-4 shrink-0 text-foreground-subtle max-md:hidden @max-[13rem]:hidden" aria-hidden="true" />}
      </div>
    </div>
  );
}
