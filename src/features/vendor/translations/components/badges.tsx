"use client";

import { useTranslations } from "next-intl";
import {
  AlertTriangle,
  Ban,
  Bot,
  CircleDashed,
  Clock,
  Hourglass,
  Sparkles,
  UserCheck,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { Badge, type Tone } from "@/design-system";
import type { TranslationField, TranslationItem } from "../contract";

// ============================================================
// How a translation stands, in words and badges. Every status
// the backend may answer has its wording; an unknown one is said
// neutrally rather than guessed.
// ============================================================

export type TranslationsT = ReturnType<typeof useTranslations<"vendorTranslations">>;

const LOCALE_STATUS: Record<string, { tone: Tone; icon: LucideIcon }> = {
  translated: { tone: "success", icon: UserCheck },
  in_progress: { tone: "info", icon: Hourglass },
  not_translated: { tone: "neutral", icon: CircleDashed },
  failed: { tone: "danger", icon: XCircle },
  opted_out: { tone: "neutral", icon: Ban },
};

const KNOWN_LOCALE_STATUSES = [
  "translated",
  "in_progress",
  "not_translated",
  "failed",
  "opted_out",
] as const;
type KnownLocaleStatus = (typeof KNOWN_LOCALE_STATUSES)[number];
const isKnownLocaleStatus = (status: string): status is KnownLocaleStatus =>
  (KNOWN_LOCALE_STATUSES as readonly string[]).includes(status);

/** Where a language stands for a product: translated, in progress… */
export function LocaleStatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useTranslations("vendorTranslations.status");
  const known = isKnownLocaleStatus(status);
  const style = LOCALE_STATUS[status] ?? { tone: "neutral" as Tone, icon: CircleDashed };
  return (
    <Badge tone={style.tone} icon={style.icon} className={className}>
      {known ? t(status) : t("unknown")}
    </Badge>
  );
}

const FIELD_NAMES = [
  "name",
  "short_description",
  "description",
  "meta_title",
  "meta_description",
  "value",
  "title",
  "accessories_included",
  "defects",
  "repair_history",
  "condition_comment",
] as const;
type FieldName = (typeof FIELD_NAMES)[number];

/** Name of a translated field, as the seller knows it: the name of an option is not the product's. */
export function fieldLabel(t: TranslationsT, field: string, type = "products"): string {
  if (type === "product_options" && field === "name") return t("fields.option_name");
  return (FIELD_NAMES as readonly string[]).includes(field)
    ? t(`fields.${field as FieldName}`)
    : field;
}

/** Title of a block of fields: the product, an option, a value, a variant… */
export function itemTitle(t: TranslationsT, item: TranslationItem): string {
  const label = item.label ?? "";
  switch (item.type) {
    case "products":
      return t("items.products");
    case "product_options":
      return t("items.product_options", { label });
    case "product_option_values":
      return t("items.product_option_values", { label });
    case "product_variants":
      return t("items.product_variants", { label });
    case "product_secondhand_details":
      return t("items.product_secondhand_details");
    default:
      return label || t("items.unknown");
  }
}

function engineName(t: TranslationsT, engine: string): string {
  if (engine === "azure") return t("engines.azure");
  if (engine === "deepl") return t("engines.deepl");
  return engine;
}

/** The badges of one field: where its text comes from, and what is waiting on it. */
export function FieldBadges({ field }: { field: TranslationField }) {
  const t = useTranslations("vendorTranslations");
  const badges: { key: string; tone: Tone; icon: LucideIcon; label: string }[] = [];

  if (field.value === null) {
    if (!field.draft)
      badges.push({
        key: "missing",
        tone: "neutral",
        icon: CircleDashed,
        label: t("badges.missing"),
      });
  } else if (field.origin === "human" || field.locked) {
    badges.push({ key: "human", tone: "success", icon: UserCheck, label: t("badges.human") });
  } else {
    badges.push({
      key: "machine",
      tone: "info",
      icon: Bot,
      label: field.engine
        ? t("badges.machineEngine", { engine: engineName(t, field.engine) })
        : t("badges.machine"),
    });
  }
  if (field.isNew)
    badges.push({ key: "new", tone: "info", icon: Sparkles, label: t("badges.new") });
  if (field.stale)
    badges.push({ key: "stale", tone: "warning", icon: AlertTriangle, label: t("badges.stale") });
  if (field.draft?.status === "pending")
    badges.push({ key: "pending", tone: "warning", icon: Clock, label: t("badges.pending") });
  if (field.draft?.status === "rejected")
    badges.push({ key: "rejected", tone: "danger", icon: XCircle, label: t("badges.rejected") });

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {badges.map((badge) => (
        <Badge key={badge.key} tone={badge.tone} icon={badge.icon}>
          {badge.label}
        </Badge>
      ))}
    </span>
  );
}
