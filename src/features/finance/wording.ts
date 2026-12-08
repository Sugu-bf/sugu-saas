import { ArrowUpFromLine, Bike, Building2, CircleHelp, Scale, ShoppingBag, SlidersHorizontal, Smartphone, Undo2, type LucideIcon } from "lucide-react";
import type { Tone } from "@/design-system";
import { ApiError } from "@/lib/http/api-error";
import { describeFailureWith, type Failure } from "@/lib/http/failure";
import type { FinanceProfile } from "./api";
import type { EntryKind, MethodKind, PayoutMethod, WalletEntry } from "./contract";
import type { FinanceT } from "./i18n";

// ============================================================
// How money is worded. One place: a screen never names an
// entry, a method or a failure by itself.
// ============================================================

interface KindWording {
  /** Singular, as the title of an entry. */
  label: string;
  /** Plural, as a filter. */
  filter: string;
  icon: LucideIcon;
  tone: Tone | "brand";
}

type KindKey = EntryKind | "mission" | "unknown";

const KINDS: Record<EntryKind, { icon: LucideIcon; tone: Tone | "brand" }> = {
  sale: { icon: ShoppingBag, tone: "success" },
  delivery: { icon: Bike, tone: "success" },
  withdrawal: { icon: ArrowUpFromLine, tone: "brand" },
  withdrawal_released: { icon: Undo2, tone: "info" },
  dispute: { icon: Scale, tone: "danger" },
  adjustment: { icon: SlidersHorizontal, tone: "info" },
};

const words = (key: KindKey, t: FinanceT) => ({ label: t(`kinds.${key}.label`), filter: t(`kinds.${key}.filter`) });

export function kindWording(kind: string, profile: FinanceProfile, t: FinanceT): KindWording {
  const known = (KINDS as Record<string, { icon: LucideIcon; tone: Tone | "brand" } | undefined>)[kind];
  // A kind the server sent and this portal does not know: said as such, never passed off as another.
  if (!known) return { ...words("unknown", t), icon: CircleHelp, tone: "neutral" };
  // A courier is paid for missions: the word of their own screens.
  if (kind === "delivery" && profile === "courier") return { ...known, ...words("mission", t) };
  return { ...known, ...words(kind as EntryKind, t) };
}

/** What an entry is called, and the number of what it refers to: "Vente" and "#SU-2026-000123". */
export function entryTitleParts(entry: Pick<WalletEntry, "kind" | "reference">, profile: FinanceProfile, t: FinanceT): { label: string; number: string | null } {
  const { label } = kindWording(entry.kind, profile, t);
  const number = entry.reference?.number;
  if (!number) return { label, number: null };
  return { label, number: entry.reference?.type === "order" || entry.reference?.type === "shipment" ? `#${number.replace(/^#/, "")}` : number };
}

/** "Vente #SU-2026-000123", "Retrait PO-AB12CD34", "Ajustement". */
export function entryTitle(entry: Pick<WalletEntry, "kind" | "reference">, profile: FinanceProfile, t: FinanceT): string {
  const { label, number } = entryTitleParts(entry, profile, t);
  return number ? `${label} ${number}` : label;
}

/** What an entry is, in a sentence, for its detail. */
export function entryExplanation(entry: Pick<WalletEntry, "kind">, profile: FinanceProfile, t: FinanceT): string {
  switch (entry.kind) {
    case "sale":
      return t("explanations.sale");
    case "delivery":
      return profile === "courier" ? t("explanations.deliveryCourier") : t("explanations.deliveryAgency");
    case "withdrawal":
      return t("explanations.withdrawal");
    case "withdrawal_released":
      return t("explanations.withdrawalReleased");
    case "dispute":
      return t("explanations.dispute");
    case "adjustment":
      return t("explanations.adjustment");
    default:
      return t("explanations.other");
  }
}

// ── Payout methods ──────────────────────────────────────────

export const methodKindLabel = (kind: MethodKind, t: FinanceT): string => t(`methodKind.${kind}`);

/** The name of a method: the operator or the bank the server gave, else what kind of account it is. */
export const methodName = (method: Pick<PayoutMethod, "kind" | "label">, t: FinanceT): string => method.label || methodKindLabel(method.kind, t);

/** `PayoutMethod` of a withdrawal: `mobile_money`, `bank`, `cash`. */
export function payoutMethodLabel(method: string | null, t: FinanceT): string {
  if (method === "mobile_money" || method === "bank" || method === "cash") return t(`payoutMethod.${method}`);
  return "—";
}

export const methodIcon = (method: Pick<PayoutMethod, "kind">): LucideIcon => (method.kind === "bank" ? Building2 : Smartphone);

/**
 * Colour of the tile of a method. A tint of the palette, picked from the
 * operator so that two accounts are told apart at a glance — not a logo.
 */
export function methodTone(method: Pick<PayoutMethod, "kind" | "provider">): Tone | "brand" {
  if (method.kind === "bank") return "info";
  if (method.provider?.startsWith("orange")) return "brand";
  if (method.provider?.startsWith("moov")) return "info";
  if (method.provider?.startsWith("mtn")) return "warning";
  return "neutral";
}

// ── Failures ────────────────────────────────────────────────

export function describeFinanceFailure(error: unknown, t: FinanceT): Failure {
  return describeFailureWith(error, {
    not_found: t("failures.not_found"),
    forbidden: t("failures.forbidden"),
    conflict: t("failures.conflict"),
    refused: t("failures.refused"),
    throttled: t("failures.throttled"),
  });
}

/** The account may not read this money at all (a 403 on a read): the screen says so instead of an error to retry. */
export const isForbidden = (error: unknown) => error instanceof ApiError && error.status === 403;
