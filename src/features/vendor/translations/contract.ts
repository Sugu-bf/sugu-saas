import { z } from "zod";

// ============================================================
// Product content translations, seller side — contract with
// `sellers/products/{id}/translations*`, `.../translation-settings`
// and `sellers/translations` (Laravel: SellerProductTranslationController,
// SellerTranslationOverviewController; docs/CONTENT_TRANSLATIONS.md §6).
//
// The original never changes. A seller's correction is a proposal that
// Sugu reviews: until it is approved, buyers keep seeing the published
// version (machine) or the original. Statuses are kept as the backend
// codes; an unknown one is shown neutrally, never guessed.
// ============================================================

/** Status of a target language for a product (`status` of a locale entry). */
export const LOCALE_STATUSES = [
  "translated",
  "in_progress",
  "not_translated",
  "failed",
  "opted_out",
] as const;
export type LocaleStatus = (typeof LOCALE_STATUSES)[number];

/** States of the overview filter and of its `summary`, in the order they are offered. */
export const OVERVIEW_STATES = [
  "to_review",
  "pending",
  "rejected",
  "stale",
  "failed",
  "in_progress",
  "not_translated",
  "opted_out",
] as const;
export type OverviewState = (typeof OVERVIEW_STATES)[number];

/** Families of content a product holds, as the API names them (`type` of an item). */
export const ITEM_TYPES = [
  "products",
  "product_options",
  "product_option_values",
  "product_variants",
  "product_secondhand_details",
] as const;

const id = z.union([z.string().min(1), z.number()]).transform(String);
const nullableString = z
  .string()
  .nullish()
  .transform((value) => (value == null || value === "" ? null : value));
const count = z.number().int().nonnegative().catch(0);

const rawDraftSchema = z.object({
  value: z.string().nullish(),
  status: z.string(),
  rejection_reason: z.string().nullish(),
  submitted_at: z.string().nullish(),
});

const rawFieldSchema = z.object({
  field: z.string(),
  format: z.string().nullish(),
  max: z.number().int().positive().nullish(),
  original: z.string(),
  value: z.string().nullish(),
  origin: z.string().nullish(),
  engine: z.string().nullish(),
  published: z.boolean().nullish(),
  stale: z.boolean().nullish(),
  locked: z.boolean().nullish(),
  new: z.boolean().nullish(),
  published_at: z.string().nullish(),
  draft: rawDraftSchema.nullish(),
});

const rawItemSchema = z.object({
  type: z.string(),
  id,
  label: z.string().nullish(),
  fields: z.array(rawFieldSchema),
});

const rawCountsSchema = z.object({
  fields: count,
  published: count,
  machine: count,
  human: count,
  missing: count,
  stale: count,
  new: count,
  pending: count,
  rejected: count,
});

const rawLocaleSchema = z.object({
  locale: z.string(),
  name: z.string().nullish(),
  status: z.string(),
  task: z.object({ status: z.string(), completed_at: z.string().nullish() }).nullish(),
  counts: rawCountsSchema.partial().nullish(),
  items: z.array(rawItemSchema).nullish(),
});

export interface TranslationDraft {
  value: string | null;
  /** `pending`: Sugu is checking it. `rejected`: refused, with the reason. */
  status: "pending" | "rejected" | string;
  rejectionReason: string | null;
  submittedAt: string | null;
}

export interface TranslationField {
  field: string;
  /** `html`: rich text (the description); `text` otherwise. */
  format: "text" | "html";
  /** Longest translation the server accepts; null when it sets none. */
  max: number | null;
  /** The text as the seller wrote it, in the language of origin. */
  original: string;
  /** Last published value; null when there is none. */
  value: string | null;
  /** `machine` or `human`; null when there is no value. */
  origin: string | null;
  /** Engine of a machine translation (`azure`, `deepl`); null otherwise. */
  engine: string | null;
  /** Seen by buyers: published and made on the current original. */
  published: boolean;
  /** Made on an older original: never shown to buyers. */
  stale: boolean;
  /** A human version: the machine never overwrites it. */
  locked: boolean;
  /** A machine translation published since the seller last opened the screen. */
  isNew: boolean;
  publishedAt: string | null;
  draft: TranslationDraft | null;
}

export interface TranslationItem {
  /** `products`, `product_options`… (see ITEM_TYPES). */
  type: string;
  id: string;
  /** Name of the option, value, variant title or SKU; null for the product and second-hand details. */
  label: string | null;
  fields: TranslationField[];
}

export interface LocaleCounts {
  fields: number;
  published: number;
  machine: number;
  human: number;
  missing: number;
  stale: number;
  new: number;
  pending: number;
  rejected: number;
}

export interface LocaleSummary {
  locale: string;
  /** Native name of the language (`English`). */
  name: string;
  status: string;
  task: { status: string; completedAt: string | null } | null;
  counts: LocaleCounts;
}

export interface LocaleTranslations extends LocaleSummary {
  items: TranslationItem[];
}

export interface AvailableLocale {
  code: string;
  name: string;
}

export interface ProductTranslations {
  product: { id: string; name: string; status: string | null };
  /** Language the seller wrote the product in; null while it is to be detected. */
  sourceLocale: string | null;
  optOut: boolean;
  /** Translated automatically right now (online, not opted out). */
  autoTranslated: boolean;
  availableLocales: AvailableLocale[];
  /** Target languages: every proposed language but the original. */
  locales: LocaleTranslations[];
}

const EMPTY_COUNTS: LocaleCounts = {
  fields: 0,
  published: 0,
  machine: 0,
  human: 0,
  missing: 0,
  stale: 0,
  new: 0,
  pending: 0,
  rejected: 0,
};

function fieldOf(raw: z.infer<typeof rawFieldSchema>): TranslationField {
  return {
    field: raw.field,
    format: raw.format === "html" ? "html" : "text",
    max: raw.max ?? null,
    original: raw.original,
    value: raw.value == null || raw.value === "" ? null : raw.value,
    origin: raw.origin ?? null,
    engine: raw.engine ?? null,
    published: Boolean(raw.published),
    stale: Boolean(raw.stale),
    locked: Boolean(raw.locked),
    isNew: Boolean(raw.new),
    publishedAt: raw.published_at ?? null,
    draft: raw.draft
      ? {
          value: raw.draft.value ?? null,
          status: raw.draft.status,
          rejectionReason: raw.draft.rejection_reason || null,
          submittedAt: raw.draft.submitted_at ?? null,
        }
      : null,
  };
}

function localeOf(raw: z.infer<typeof rawLocaleSchema>): LocaleTranslations {
  return {
    locale: raw.locale,
    name: raw.name || raw.locale.toUpperCase(),
    status: raw.status,
    task: raw.task ? { status: raw.task.status, completedAt: raw.task.completed_at ?? null } : null,
    counts: { ...EMPTY_COUNTS, ...(raw.counts ?? {}) },
    items: (raw.items ?? []).map((item) => ({
      type: item.type,
      id: item.id,
      label: item.label || null,
      fields: item.fields.map(fieldOf),
    })),
  };
}

/** A language entry without its fields. */
function summaryOf(locale: LocaleTranslations): LocaleSummary {
  return {
    locale: locale.locale,
    name: locale.name,
    status: locale.status,
    task: locale.task,
    counts: locale.counts,
  };
}

const rawProductTranslationsSchema = z.object({
  product: z.object({ id, name: z.string(), status: nullableString }),
  source_locale: nullableString,
  translation_opt_out: z.boolean().nullish(),
  auto_translated: z.boolean().nullish(),
  available_locales: z.array(z.object({ code: z.string(), name: z.string().nullish() })).nullish(),
  locales: z.array(rawLocaleSchema),
});

/** `data` of the product screen, and of every write on it. */
export function parseProductTranslations(raw: unknown): ProductTranslations {
  const payload = rawProductTranslationsSchema.parse(raw);
  return {
    product: payload.product,
    sourceLocale: payload.source_locale,
    optOut: Boolean(payload.translation_opt_out),
    autoTranslated: Boolean(payload.auto_translated),
    availableLocales: (payload.available_locales ?? []).map((locale) => ({
      code: locale.code,
      name: locale.name || locale.code.toUpperCase(),
    })),
    locales: payload.locales.map(localeOf),
  };
}

// ── Overview ────────────────────────────────────────────────

const rawOverviewRowSchema = z.object({
  id,
  name: z.string(),
  sku: nullableString,
  image: nullableString,
  status: nullableString,
  source_locale: nullableString,
  translation_opt_out: z.boolean().nullish(),
  auto_translated: z.boolean().nullish(),
  updated_at: nullableString,
  locales: z.array(rawLocaleSchema),
});

export interface OverviewRow {
  id: string;
  name: string;
  sku: string | null;
  image: string | null;
  status: string | null;
  sourceLocale: string | null;
  optOut: boolean;
  autoTranslated: boolean;
  updatedAt: string | null;
  locales: LocaleSummary[];
}

export interface OverviewPage {
  rows: OverviewRow[];
  page: number;
  pageSize: number;
  total: number;
  lastPage: number;
  /** Products in each state over the whole catalogue (same locale and search filters). */
  summary: Record<OverviewState, number>;
  /** Languages the platform proposes. */
  locales: string[];
}

const rawOverviewSchema = z.object({
  data: z.array(z.unknown()),
  meta: z.object({
    current_page: z.number().int().positive(),
    per_page: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    last_page: z.number().int().nonnegative(),
  }),
  summary: z.record(z.string(), z.number()).nullish(),
  locales: z.array(z.string()).nullish(),
});

export function parseOverviewPage(raw: unknown): OverviewPage {
  const page = rawOverviewSchema.parse(raw);
  const summary = Object.fromEntries(
    OVERVIEW_STATES.map((state) => [state, Math.max(0, Math.trunc(page.summary?.[state] ?? 0))]),
  ) as Record<OverviewState, number>;
  return {
    rows: page.data.map((entry) => {
      const row = rawOverviewRowSchema.parse(entry);
      return {
        id: row.id,
        name: row.name,
        sku: row.sku,
        image: row.image,
        status: row.status,
        sourceLocale: row.source_locale,
        optOut: Boolean(row.translation_opt_out),
        autoTranslated: Boolean(row.auto_translated),
        updatedAt: row.updated_at,
        locales: row.locales.map((locale) => summaryOf(localeOf(locale))),
      };
    }),
    page: page.meta.current_page,
    pageSize: page.meta.per_page,
    total: page.meta.total,
    lastPage: page.meta.last_page,
    summary,
    locales: page.locales ?? [],
  };
}

// ── Writes ──────────────────────────────────────────────────

/** One proposed translation, as `PUT sellers/products/{id}/translations/{locale}` takes it. */
export interface ProposedField {
  type: string;
  id: string;
  field: string;
  value: string;
}

export interface TranslationSettings {
  sourceLocale?: string | null;
  optOut?: boolean;
}

/** Key of a field in the screen state and in the 422 errors: `type:id:field`. */
export const fieldKey = (type: string, itemId: string, field: string) =>
  `${type}:${itemId}:${field}`;

/** The text a translation field starts from: the seller's pending or refused proposal, else the published value. */
export function startingValue(field: TranslationField): string {
  return field.draft?.value ?? field.value ?? "";
}
