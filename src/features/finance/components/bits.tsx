"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ChevronRight, type LucideIcon } from "lucide-react";
import { DescriptionList, EmptyState, ErrorState, Money, Sheet, SheetContent, Skeleton, StatusBadge, cn, formatMoneyFromCents, iconTileClass, useFormatCents, useMoneyParts, type DescriptionItem, type MoneyCents, type Tone } from "@/design-system";
import { formatDayTime, formatLongDateTime } from "@/features/agency/format";
import type { FinanceProfile } from "../api";
import { signedAmount, type PayoutMethod, type WalletEntry, type Withdrawal } from "../contract";
import type { FinanceT } from "../i18n";
import { entryExplanation, entryTitle, entryTitleParts, kindWording, methodIcon, methodName, methodTone, payoutMethodLabel } from "../wording";

// The pieces every money screen is built from, after its mock-ups (V5).

/** Frame of a money page: the Foundation scope, and a width that reads on a phone and on a desk. */
export function FinancePage({ children, narrow = false, className, ...props }: { children: ReactNode; narrow?: boolean; className?: string; "aria-busy"?: boolean }) {
  return (
    <div className={cn("sugu-ui mx-auto flex w-full flex-col gap-4", narrow ? "max-w-2xl" : "max-w-[80rem]", className)} {...props}>
      {children}
    </div>
  );
}

/**
 * Gives the focus back to what opened a panel or a dialog, once it closes.
 * They are opened from a row or a menu, not from a trigger of their own:
 * left alone, the focus would fall back to the top of the page.
 */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null);
  return {
    remember: () => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    },
    restore: () => {
      const target = opener.current;
      // After the panel has let go of the focus it trapped.
      if (target?.isConnected) window.setTimeout(() => target.focus(), 0);
    },
  };
}

/** Heading of a money screen: the way back, the title, what the screen offers. */
export function FinanceHeader({ title, back, actions, children }: { title: string; back?: { label: string; href: string }; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-1">
      <div className="flex min-h-touch items-center gap-2 md:gap-3">
        {back && (
          <Link
            href={back.href}
            aria-label={back.label}
            title={back.label}
            className="-ml-2 flex size-touch shrink-0 items-center justify-center rounded-button text-foreground hover:bg-surface-hover md:ml-0 md:size-control md:border md:border-border-strong md:bg-surface"
          >
            <ArrowLeft className="size-5 md:size-4" aria-hidden="true" />
          </Link>
        )}
        <h1 className="min-w-0 flex-1 text-page-title text-foreground [overflow-wrap:anywhere]">{title}</h1>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

/** Tinted square behind an icon: what a row is about, told by its colour. */
export function IconTile({ icon: Icon, tone, size = "md" }: { icon: LucideIcon; tone: Tone | "brand"; size?: "md" | "lg" }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-control", size === "lg" ? "size-11" : "size-10", iconTileClass[tone])}>
      <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

/** A card with a title and, on its right, a link to the whole list. */
export function Block({ title, action, children, className }: { title: string; action?: { label: string; href: string }; children: ReactNode; className?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-panel border border-border bg-surface", className)}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
        <h2 className="min-w-0 text-section-title text-foreground">{title}</h2>
        {action && (
          <Link href={action.href} className="shrink-0 rounded-compact text-label font-semibold text-primary hover:underline">
            {action.label}
          </Link>
        )}
      </div>
      <div className="min-w-0 flex-1 px-4 pb-4">{children}</div>
    </section>
  );
}

// ── Amounts ─────────────────────────────────────────────────

/**
 * An amount as a key figure: the number, then its unit smaller beside it.
 * The number is never broken nor cut: in a narrow card the unit goes under
 * it, and a number of ten digits or more is drawn smaller.
 */
export function FigureAmount({ cents, fcfa = false }: { cents: MoneyCents; /** Cash held in hand: always FCFA, the money actually counted. */ fcfa?: boolean }) {
  const converted = useMoneyParts()(cents / 100);
  const { value: number, unit } = fcfa ? { value: formatMoneyFromCents(cents, { currency: false }), unit: "FCFA" } : converted;
  return (
    <>
      <span className={cn("whitespace-nowrap", number.length > 11 && "text-[1.125rem] leading-7 md:text-kpi")}>{number}</span>
      {unit && (
        <>
          {" "}
          <span className="text-body font-semibold whitespace-nowrap text-foreground-muted">{unit}</span>
        </>
      )}
    </>
  );
}

/** A movement: green with a plus when it came in, red with a minus when it left. */
export function MovementAmount({ entry, className }: { entry: Pick<WalletEntry, "direction" | "amount">; className?: string }) {
  return <Money cents={signedAmount(entry)} showPlus className={cn("font-semibold", entry.direction === "credit" ? "text-success-fg" : "text-danger-fg", className)} />;
}

// ── Operations ──────────────────────────────────────────────

export interface ListLoad {
  /** First load: nothing to show yet. */
  loading: boolean;
  /** The load failed and there is nothing on screen to keep. */
  failed: boolean;
  errorMessage: string;
  onRetry: () => void;
}

/**
 * The movements of a wallet, one a row: what it is, when, how much, and the
 * state of the withdrawal when it is one. A row opens its detail.
 *
 * An empty list is only drawn from an answer: while loading it is skeletons,
 * and a failure is said as a failure — never as "no operation".
 */
export function OperationList({
  entries,
  profile,
  load,
  empty,
  onOpen,
  label,
  detailed = false,
}: {
  entries: WalletEntry[];
  profile: FinanceProfile;
  load: ListLoad;
  empty: { icon: LucideIcon; title: string; description: string };
  onOpen: (entry: WalletEntry) => void;
  label: string;
  /** On a wide screen, a column says what each movement is: for the full history. */
  detailed?: boolean;
}) {
  const t = useTranslations("finance");
  const locale = useLocale();
  const formatCents = useFormatCents();
  if (load.loading) {
    return (
      <div className="flex flex-col gap-3 py-2" aria-busy>
        <p role="status" className="sr-only">
          {t("operations.loading")}
        </p>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-12 rounded-control" />
        ))}
      </div>
    );
  }
  if (load.failed) return <ErrorState description={load.errorMessage} onRetry={load.onRetry} />;
  if (entries.length === 0) return <EmptyState icon={empty.icon} title={empty.title} description={empty.description} />;

  return (
    <ul aria-label={label} className="flex flex-col divide-y divide-border">
      {entries.map((entry) => {
        const wording = kindWording(entry.kind, profile, t);
        const title = entryTitle(entry, profile, t);
        const parts = entryTitleParts(entry, profile, t);
        return (
          <li key={entry.id}>
            <button
              type="button"
              onClick={() => onOpen(entry)}
              aria-label={t("operations.rowLabel", { title, amount: formatCents(signedAmount(entry), { showPlus: true }) })}
              className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-control px-2 py-3 text-left transition-colors duration-100 hover:bg-surface-hover"
            >
              <IconTile icon={wording.icon} tone={wording.tone} />
              <span className={cn("flex min-w-0 flex-1 flex-col", detailed && "lg:max-w-80")}>
                {/* The number is what the row is looked for by: it goes under its word when both do not fit, and is never cut. */}
                <span className="text-body font-semibold text-foreground">
                  {parts.label}
                  {parts.number && (
                    <>
                      {" "}
                      <span className="whitespace-nowrap">{parts.number}</span>
                    </>
                  )}
                </span>
                <span className="text-meta text-foreground-muted tabular-nums">{formatDayTime(entry.bookedAt, new Date(), locale)}</span>
              </span>
              {/* Whole: the sentence carries a number, and a number is never cut. */}
              {detailed && <span className="hidden min-w-0 flex-1 text-label font-normal text-foreground-muted [overflow-wrap:anywhere] lg:block">{entry.detail ?? entryExplanation(entry, profile, t)}</span>}
              <span className="flex shrink-0 flex-col items-end gap-1">
                <MovementAmount entry={entry} className="text-body" />
                {entry.kind === "withdrawal" && <StatusBadge domain="payout" code={entry.status} />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ── Details ─────────────────────────────────────────────────

/** The lines of a withdrawal request: what was asked, what it costs, where it goes, where it stands. */
export function withdrawalItems(withdrawal: Withdrawal, t: FinanceT, locale: string): DescriptionItem[] {
  return [
    { label: t("withdrawalItems.reference"), value: withdrawal.number ?? "—" },
    { label: t("withdrawalItems.requested"), value: <Money cents={withdrawal.amount} /> },
    { label: t("withdrawalItems.fee"), value: <Money cents={withdrawal.fee} /> },
    { label: t("withdrawalItems.net"), value: <Money cents={withdrawal.net} className="font-semibold text-foreground" /> },
    { label: t("withdrawalItems.method"), value: payoutMethodLabel(withdrawal.method, t) },
    { label: t("withdrawalItems.account"), value: withdrawal.destination ?? "—" },
    { label: t("withdrawalItems.requestedAt"), value: formatLongDateTime(withdrawal.requestedAt, locale) },
    ...(withdrawal.paidAt ? [{ label: t("withdrawalItems.paidAt"), value: formatLongDateTime(withdrawal.paidAt, locale) }] : []),
    { label: t("withdrawalItems.status"), value: <StatusBadge domain="payout" code={withdrawal.status} /> },
  ];
}

/** What the state of a request means for the money, in a sentence. */
export function withdrawalNote(withdrawal: Withdrawal, t: FinanceT): { tone: "info" | "success" | "warning" | "danger"; text: string } | null {
  switch (withdrawal.status) {
    case "pending":
      return { tone: "info", text: withdrawal.delay ? t("withdrawalNotes.pendingDelay", { delay: withdrawal.delay }) : t("withdrawalNotes.pending") };
    case "approved":
      return { tone: "info", text: t("withdrawalNotes.approved") };
    case "processing":
      return { tone: "info", text: t("withdrawalNotes.processing") };
    case "paid":
      return { tone: "success", text: t("withdrawalNotes.paid") };
    case "failed":
      return { tone: "warning", text: t("withdrawalNotes.failed") };
    case "rejected":
      return { tone: "danger", text: t("withdrawalNotes.rejected") };
    case "canceled":
      return { tone: "info", text: t("withdrawalNotes.canceled") };
    default:
      return null;
  }
}

/** Detail of one movement, in a panel: what the server knows of it, nothing more. */
export function EntrySheet({ entry, profile, onClose, footer }: { entry: WalletEntry | null; profile: FinanceProfile; onClose: () => void; footer?: (entry: WalletEntry) => ReactNode }) {
  const t = useTranslations("finance");
  const locale = useLocale();
  return (
    <Sheet open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      {entry && (
        <SheetContent title={t("operations.sheetTitle")} footer={footer?.(entry)}>
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3 rounded-panel border border-border bg-surface-subtle p-4">
              <IconTile icon={kindWording(entry.kind, profile, t).icon} tone={kindWording(entry.kind, profile, t).tone} size="lg" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="text-section-title text-foreground [overflow-wrap:anywhere]">{entryTitle(entry, profile, t)}</p>
                <p className="text-meta text-foreground-muted tabular-nums">{formatLongDateTime(entry.bookedAt, locale)}</p>
                <MovementAmount entry={entry} className="mt-1 text-kpi" />
              </div>
            </div>

            <p className="text-body text-foreground-muted">{entryExplanation(entry, profile, t)}</p>

            <DescriptionList
              items={[
                { label: t("operations.type"), value: kindWording(entry.kind, profile, t).label },
                { label: t("operations.direction"), value: entry.direction === "credit" ? t("operations.credit") : t("operations.debit") },
                ...(entry.reference?.number ? [{ label: t("operations.reference"), value: entry.reference.number }] : []),
                ...(entry.detail ? [{ label: t("operations.detail"), value: entry.detail }] : []),
                { label: t("operations.amount"), value: <Money cents={entry.amount} /> },
              ]}
            />

            {entry.withdrawal && (
              <section className="flex flex-col gap-2">
                <h3 className="text-section-title text-foreground">{t("operations.withdrawalRequest")}</h3>
                <DescriptionList items={withdrawalItems(entry.withdrawal, t, locale)} />
              </section>
            )}
          </div>
        </SheetContent>
      )}
    </Sheet>
  );
}

// ── Payout methods ──────────────────────────────────────────

/** A payout method as a line: its tile, its name, its masked account. */
export function MethodIdentity({ method, children }: { method: PayoutMethod; children?: ReactNode }) {
  const t = useTranslations("finance");
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <IconTile icon={methodIcon(method)} tone={methodTone(method)} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-body font-semibold text-foreground">{methodName(method, t)}</span>
          {children}
        </span>
        <span className="truncate text-label font-normal text-foreground-muted tabular-nums">{[method.account, method.holder].filter(Boolean).join(" · ") || t("operations.accountMissing")}</span>
      </span>
    </span>
  );
}

/** A row that leads somewhere: a label, what it says, a chevron. */
export function LinkRow({ href, icon, tone = "neutral", title, description }: { href: string; icon: LucideIcon; tone?: Tone | "brand"; title: string; description?: ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-panel border border-border bg-surface p-3 transition-colors duration-100 hover:border-border-strong">
      <IconTile icon={icon} tone={tone} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body font-semibold text-foreground">{title}</span>
        {description && <span className="truncate text-label font-normal text-foreground-muted">{description}</span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
    </Link>
  );
}
