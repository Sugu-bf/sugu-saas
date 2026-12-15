"use client";

import { useEffect, useId, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { AlertCircle, ArrowLeft, ArrowRight, Check, Circle, Pencil, Save, Send, X } from "@/components/icons";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Combobox,
  FormActions,
  FormField,
  IconButton,
  Input,
  Money,
  PageHeader,
  Section,
  Select,
  StatusBadge,
  Stepper,
  Switch,
  asFrancs,
  cn,
  formatMoneyFromFrancs,
  type StepDefinition,
} from "@/design-system";
import { LOCALE_META, isLocale } from "@/i18n/locales";
import { ApiError } from "@/lib/http/api-error";
import { isOutcomeUnknown } from "@/lib/http/failure";
import type { ProductCategoryOption } from "../api";
import { ProductImage, StockLine } from "../components/product-bits";
import type { ProductDetail } from "../contract";
import { useDescribeCatalogFailure } from "../errors";
import { useProductCategoryOptions, useSaveProduct, useSubmitProduct } from "../hooks";
import {
  EMPTY_FORM,
  buildProductBody,
  combinationLabel,
  formFromProduct,
  isOriginCountry,
  keptPhotos,
  originCountryOptions,
  plainText,
  SOURCE_LOCALES,
  validateForm,
  type FormErrors,
  type PhotoDraft,
  type ProductForm as FormState,
  type SaveIntent,
} from "./model";
import { PhotosField } from "./photos-field";
import { RichText } from "./rich-text";
import { RichTextEditor } from "./rich-text-editor";
import { TiersEditor, VariantsField } from "./variants-field";

// ============================================================
// Product form, in four steps (creation and edition):
//   1. Informations   2. Photos   3. Prix et stock   4. Récapitulatif
//
// The steps are a way through the form, not a gate: a draft can be saved
// from any of them, and the steps of an existing product are all a tap away.
// Publication is not decided here: "Soumettre à validation" queues the
// product for moderation.
//
// Where the page is wide enough (1040px: the editor keeps its toolbar on one
// row beside it), the steps share it with a panel
// that stays in view: the card the catalogue will show, and what moderation
// still needs. Narrower, the last step says both.
// ============================================================

type FormT = ReturnType<typeof useTranslations<"vendorCatalog.form">>;

/** The steps, named by `vendorCatalog.form.steps.<id>`. */
const STEPS = [{ id: "informations" }, { id: "photos" }, { id: "pricing" }, { id: "review" }] as const;
type StepId = (typeof STEPS)[number]["id"];
const REVIEW = STEPS.length - 1;

const stepName = (t: FormT, id: StepId) => t(`steps.${id}`);

/** The steps with their names, for the stepper. */
function stepDefinitions(t: FormT): StepDefinition[] {
  return STEPS.map((item) => ({ id: item.id, label: stepName(t, item.id) }));
}

type FieldKey =
  | "name"
  | "sourceLocale"
  | "categoryIds"
  | "descriptionHtml"
  | "weight"
  | "photos"
  | "price"
  | "compareAtPrice"
  | "stock"
  | "minOrderQuantity"
  | "lowStockThreshold"
  | "tiers"
  | "axes"
  | "variants";

/** Label (key of `vendorCatalog.form.fields`), control id and step of each field, for the error summary. */
const FIELDS: Record<string, { label: FieldKey; id: string; step: number }> = {
  name: { label: "name", id: "product-name", step: 0 },
  sourceLocale: { label: "sourceLocale", id: "product-source-locale", step: 0 },
  categoryIds: { label: "categoryIds", id: "product-category", step: 0 },
  descriptionHtml: { label: "descriptionHtml", id: "product-description", step: 0 },
  weight: { label: "weight", id: "product-weight", step: 0 },
  photos: { label: "photos", id: "product-photos", step: 1 },
  price: { label: "price", id: "product-price", step: 2 },
  compareAtPrice: { label: "compareAtPrice", id: "product-compare-price", step: 2 },
  stock: { label: "stock", id: "product-stock", step: 2 },
  minOrderQuantity: { label: "minOrderQuantity", id: "product-min-quantity", step: 2 },
  lowStockThreshold: { label: "lowStockThreshold", id: "product-threshold", step: 2 },
  tiers: { label: "tiers", id: "product-tiers", step: 2 },
  axes: { label: "axes", id: "product-variants", step: 2 },
  variants: { label: "variants", id: "product-variants", step: 2 },
};

/** Field of a Laravel validation error → field of the form. */
const SERVER_FIELD: Record<string, string> = {
  name: "name",
  source_locale: "sourceLocale",
  translation_opt_out: "sourceLocale",
  description: "descriptionHtml",
  price: "price",
  compareAtPrice: "compareAtPrice",
  stock: "stock",
  stockQuantity: "stock",
  minOrderQuantity: "minOrderQuantity",
  lowStockThreshold: "lowStockThreshold",
  weight: "weight",
  primary_category_id: "categoryIds",
  category: "categoryIds",
  images: "photos",
  gallery: "photos",
  bulkPrices: "tiers",
  variants: "variants",
};

/** What saving changes for a product that is not waiting for the seller (`vendorCatalog.form.statusNote.<status>`). */
const STATUS_NOTE = ["active", "submitted", "suspended", "archived"] as const;
type StatusNote = (typeof STATUS_NOTE)[number];
const statusNoteOf = (status: string): StatusNote | undefined => STATUS_NOTE.find((candidate) => candidate === status);

/** A product moderation sent back to the seller (`vendorCatalog.form.correction.<key>`). */
const CORRECTION: Record<string, { tone: "warning" | "danger"; key: "rejected" | "changesRequested" }> = {
  rejected: { tone: "danger", key: "rejected" },
  changes_requested: { tone: "warning", key: "changesRequested" },
};

const stepOfError = (key: string) => (key.startsWith("variant.") ? 2 : (FIELDS[key]?.step ?? 0));

/** Variant errors are shown on their rows; the summary counts them once. */
function summarised(errors: FormErrors, t: FormT): FormErrors {
  const summary: FormErrors = {};
  let variantCount = 0;
  for (const [key, message] of Object.entries(errors)) {
    if (key.startsWith("variant.")) variantCount += 1;
    else summary[key] = message;
  }
  if (variantCount > 0 && !summary.variants) {
    summary.variants = t("variantErrors", { count: variantCount });
  }
  return summary;
}

function serverErrors(error: unknown): FormErrors {
  if (!(error instanceof ApiError)) return {};
  const mapped: FormErrors = {};
  for (const [key, messages] of Object.entries(error.errors ?? {})) {
    const field = SERVER_FIELD[key.split(".")[0]];
    if (field && messages[0] && !mapped[field]) mapped[field] = messages[0];
  }
  return mapped;
}

/** What moderation needs, and the step where each is filled. */
interface ReadinessCheck {
  /** Key of `vendorCatalog.form.readiness.checks`. */
  label: "name" | "category" | "description" | "photo" | "price";
  done: boolean;
  step: number;
  field: string;
}

function readiness(form: FormState): ReadinessCheck[] {
  return [
    { label: "name", done: form.name.trim().length >= 3, step: 0, field: "name" },
    { label: "category", done: form.categoryIds.length > 0, step: 0, field: "categoryIds" },
    { label: "description", done: plainText(form.descriptionHtml).length > 0, step: 0, field: "descriptionHtml" },
    { label: "photo", done: keptPhotos(form).length > 0, step: 1, field: "photos" },
    { label: "price", done: Number(form.price.replace(",", ".")) > 0, step: 2, field: "price" },
  ];
}


const FOCUSABLE = "input:not([type='hidden']), select, textarea, button, [contenteditable='true']";

/** Brings a field of the step on screen into view, with the caret in it. */
function reach(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView({ block: "center" });
  (target.matches(FOCUSABLE) ? target : target.querySelector<HTMLElement>(FOCUSABLE))?.focus({ preventScroll: true });
}

type SetForm = Dispatch<SetStateAction<FormState>>;
type SetField = <K extends keyof FormState>(field: K, value: FormState[K]) => void;

export interface ProductFormProps {
  product?: ProductDetail;
  /** Id of the step to open on (`photos`…), for a link that sends to one of them. Unknown: the first. */
  initialStep?: string;
}

/**
 * Releases the addresses of the local previews, once the form is gone.
 *
 * It lived in `PhotosField`, which unmounts as soon as the seller leaves the
 * "Photos" step: the summary then showed "Image indisponible" in place of the
 * pictures just added, since their blob addresses had been revoked under it. A
 * detoured picture escaped it, its `url` being served by the backend.
 */
function useLocalPreviews(photos: PhotoDraft[]) {
  const latest = useRef(photos);
  useEffect(() => {
    latest.current = photos;
  }, [photos]);
  useEffect(
    () => () => {
      for (const photo of latest.current) {
        if (photo.file) URL.revokeObjectURL(photo.originalUrl ?? photo.url);
      }
    },
    [],
  );
}

export function ProductForm({ product, initialStep }: ProductFormProps) {
  const tc = useTranslations("vendorCatalog");
  const t = useTranslations("vendorCatalog.form");
  const tErrors = useTranslations("errors");
  const describeFailure = useDescribeCatalogFailure();
  const router = useRouter();
  const uiLocale = useLocale();
  const editing = Boolean(product);
  // A new product is presumed written in the language of the interface; the seller can say otherwise.
  const [form, setForm] = useState<FormState>(() =>
    product ? formFromProduct(product) : { ...EMPTY_FORM, sourceLocale: SOURCE_LOCALES.includes(uiLocale) ? uiLocale : EMPTY_FORM.sourceLocale },
  );
  useLocalPreviews(form.photos);
  const [step, setStep] = useState(() => Math.max(0, STEPS.findIndex((item) => item.id === initialStep)));
  const [errors, setErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  // The save got no answer (timeout, network): the product may exist. Retrying
  // blindly could create it twice, so the seller is sent to check first (UAT-003).
  const [unsure, setUnsure] = useState(false);
  const [running, setRunning] = useState<SaveIntent | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const steps = useRef<HTMLDivElement>(null);
  // The field asked for by "Compléter", reached once its step is on screen.
  const wanted = useRef<string | null>(null);
  // Counts the moves between steps and the refusals: each one brings the
  // reader back to the top of the step.
  const [moves, setMoves] = useState(0);

  const categories = useProductCategoryOptions();
  const save = useSaveProduct();
  const submit = useSubmitProduct();

  // A new product, or one the workflow allows to submit again.
  const canSubmit = product ? product.canSubmit : true;
  const set: SetField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const summary = useMemo(() => summarised(errors, t), [errors, t]);
  const stepDefs = useMemo(() => stepDefinitions(t), [t]);
  const checks = useMemo(() => readiness(form), [form]);
  // A step is ticked once nothing moderation asks for is missing from it.
  const completedSteps = useMemo(
    () =>
      STEPS.slice(0, REVIEW)
        .filter((_, index) => checks.filter((check) => check.step === index).every((check) => check.done))
        .map((item) => item.id),
    [checks],
  );
  const errorSteps = useMemo(() => [...new Set(Object.keys(errors).map(stepOfError))].map((index) => STEPS[index].id), [errors]);
  const busy = running !== null;
  const last = step === REVIEW;

  const note = product && !canSubmit ? statusNoteOf(product.status) : undefined;
  const correction = product ? CORRECTION[product.status] : undefined;
  // Saving never changes the status: only a draft is saved "as a draft".
  const isDraft = !product || product.status === "draft";
  const saveLabel = isDraft ? t("actions.saveDraft") : t("actions.saveChanges");
  const cancelHref = product ? `/vendor/products/${product.id}` : "/vendor/products";

  // A new step starts at its top, under the steps that say where it stands,
  // and with its title announced.
  useEffect(() => {
    if (moves === 0) return;
    steps.current?.scrollIntoView({ block: "start" });
    heading.current?.focus({ preventScroll: true });
    if (wanted.current) reach(wanted.current);
    wanted.current = null;
  }, [moves]);

  /** Shows errors and goes to the first step that holds one. */
  function refuse(found: FormErrors, message: string | null = null) {
    setErrors(found);
    setFailure(message);
    setUnsure(false);
    const steps = Object.keys(found).map(stepOfError);
    if (steps.length > 0 && !steps.includes(step)) setStep(Math.min(...steps));
    setMoves((count) => count + 1);
  }

  /**
   * Going back is free. Going forward checks what was filled on the way: a
   * malformed value is fixed where it is, not discovered at the end.
   */
  function goTo(target: number) {
    wanted.current = null;
    if (busy || target === step) return;
    if (target > step) {
      const found = Object.fromEntries(Object.entries(validateForm(form, "draft", tc)).filter(([key]) => stepOfError(key) < target));
      if (Object.keys(found).length > 0) {
        refuse(found);
        return;
      }
    }
    setErrors({});
    setFailure(null);
    setUnsure(false);
    setStep(target);
    setMoves((count) => count + 1);
  }

  /** "Compléter": to the field a check asks for, through its step when it is another one. */
  function complete(check: ReadinessCheck) {
    const id = FIELDS[check.field].id;
    if (busy) return;
    if (check.step === step) {
      reach(id);
      return;
    }
    goTo(check.step);
    wanted.current = id;
  }

  async function run(intent: SaveIntent) {
    if (busy) return;
    const found = validateForm(form, intent, tc);
    if (Object.keys(found).length > 0) {
      refuse(found);
      return;
    }

    setRunning(intent);
    setErrors({});
    setFailure(null);
    setUnsure(false);

    let id: string;
    let publication: { code: string; message: string } | undefined;
    try {
      ({ id, publication } = await save.mutateAsync({ body: buildProductBody(form, editing ? "update" : "create"), id: product?.id }));
    } catch (error) {
      setRunning(null);
      if (isOutcomeUnknown(error)) {
        // Never « not saved »: the server may have finished after the wait.
        setErrors({});
        setFailure(null);
        setUnsure(true);
        setMoves((count) => count + 1);
        return;
      }
      const fields = serverErrors(error);
      refuse(fields, Object.keys(fields).length > 0 ? null : t("feedback.notSaved", { reason: describeFailure(error).message }));
      return;
    }

    if (intent === "draft") {
      // A product online whose content changed went back to review: the server says so.
      if (publication) toast.warning(publication.message);
      else toast.success(editing ? t("feedback.changesSaved") : t("feedback.draftSaved"));
      router.push(`/vendor/products/${id}`);
      return;
    }

    try {
      await submit.mutateAsync(id);
      toast.success(t("feedback.submitted"));
    } catch (error) {
      // Saved, but not queued: the product page says why and offers to retry.
      toast.error(isOutcomeUnknown(error) ? t("feedback.submitUncertain") : t("feedback.savedNotSubmitted", { reason: describeFailure(error).message }));
    }
    router.push(`/vendor/products/${id}`);
  }

  const errorCount = Object.keys(summary).length;

  return (
    // The container the form measures itself against: one column of fields, or the fields and their panel.
    <div className="@container/form w-full">
    <form
      className="sugu-ui mx-auto flex w-full max-w-3xl flex-col gap-4 @[65rem]/form:max-w-6xl"
      noValidate
      onSubmit={(event) => {
        // Enter in a field moves on; it never saves by surprise.
        event.preventDefault();
        if (!last) goTo(step + 1);
      }}
    >
      <PageHeader
        title={product ? t("header.editTitle", { name: product.name }) : t("header.newTitle")}
        breadcrumbs={
          product
            ? [{ label: t("header.products"), href: "/vendor/products" }, { label: product.name, href: `/vendor/products/${product.id}` }, { label: t("header.edit") }]
            : [{ label: t("header.products"), href: "/vendor/products" }, { label: t("header.newTitle") }]
        }
        titleAddon={product ? <StatusBadge domain="product" code={product.status} /> : undefined}
      />

      <div className="flex flex-col gap-4 @[65rem]/form:grid @[65rem]/form:grid-cols-[minmax(0,1fr)_18rem] @[65rem]/form:items-start @[65rem]/form:gap-x-5 @[69rem]/form:grid-cols-[minmax(0,1fr)_20rem] @[69rem]/form:gap-x-6">
      {/* The steps and their bar stay one block: the bar floats over the step it belongs to. */}
      <div className="flex min-w-0 flex-col gap-4">
      {/* Why the product was sent back: read before correcting it. */}
      {product && correction && (
        <Alert tone={correction.tone} title={t(`correction.${correction.key}`)}>
          {product.moderation?.reason ? <span className="block font-medium">{t("correction.reason", { reason: product.moderation.reason })}</span> : null}
          {product.moderation?.note && product.moderation.note !== product.moderation.reason ? <span className="block">{product.moderation.note}</span> : null}
          <span className="block">{t("correction.body")}</span>
        </Alert>
      )}
      {note && (
        <Alert tone="info" title={t(`statusNote.${note}.title`)}>
          {t(`statusNote.${note}.body`)}
        </Alert>
      )}

      <div ref={steps} className="scroll-mt-4">
        <Stepper
          steps={stepDefs}
          currentStep={step}
          errorSteps={errorSteps}
          completedSteps={completedSteps}
          label={product ? t("stepper.edit") : t("stepper.create")}
          onStepSelect={goTo}
        />
      </div>

      <h2 ref={heading} tabIndex={-1} className="sr-only">
        {t("stepper.heading", { number: step + 1, total: STEPS.length, name: stepName(t, STEPS[step].id) })}
      </h2>

      {(failure || unsure || errorCount > 0) && (
        <div className="flex flex-col gap-3" role="alert">
          {unsure && (
            <Alert tone="warning" title={t("unsure.title")}>
              {tErrors("failure.uncertain")}{" "}
              <Link href={product ? `/vendor/products/${product.id}` : "/vendor/products"} className="font-medium underline underline-offset-2">
                {product ? t("unsure.viewProduct") : t("unsure.viewList")}
              </Link>
              {product ? "" : t("unsure.draftMaybe")}
            </Alert>
          )}
          {failure && (
            <Alert tone="danger" title={t("summary.failed")}>
              {failure}
            </Alert>
          )}
          {errorCount > 0 && (
            <Alert tone="danger" title={t("summary.title", { count: errorCount })}>
              <ul className="mt-1 flex flex-col gap-1">
                {Object.entries(summary).map(([key, message]) => {
                  const field = FIELDS[key];
                  return (
                    <li key={key}>
                      <span className="font-medium">{t("summary.field", { label: field ? t(`fields.${field.label}`) : key })}</span> {message}
                      {field && field.step !== step && (
                        <>
                          {" "}
                          <button
                            type="button"
                            className="rounded-compact font-medium underline underline-offset-2"
                            onClick={() => {
                              setStep(field.step);
                              setMoves((count) => count + 1);
                            }}
                          >
                            {t("summary.goTo", { name: stepName(t, STEPS[field.step].id) })}
                          </button>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Alert>
          )}
        </div>
      )}

      {step === 0 && (
        <StepInformations form={form} set={set} errors={errors} categories={categories.data ?? []} categoriesLoading={categories.isLoading} categoriesFailed={categories.isError} />
      )}
      {step === 1 && <StepPhotos form={form} setForm={setForm} productId={product?.id} error={errors.photos} />}
      {step === 2 && <StepPricing form={form} set={set} setForm={setForm} errors={errors} />}
      {step === REVIEW && (
        <StepReview form={form} categories={categories.data ?? []} canSubmit={canSubmit} editing={editing} saveLabel={saveLabel} isDraft={isDraft} goTo={goTo} onComplete={complete} />
      )}

      {/* On a phone the bar holds the decisions; leaving the form is a link above it. */}
      <Link
        href={cancelHref}
        className={cn("self-center rounded-button px-3 py-2 text-body text-foreground-muted underline underline-offset-2 md:hidden", busy && "pointer-events-none opacity-60")}
      >
        {t("actions.leave")}
      </Link>

      <FormActions sticky>
        <Button asChild variant="quiet" className={cn("hidden md:inline-flex", busy && "pointer-events-none opacity-60")}>
          <Link href={cancelHref}>{t("actions.cancel")}</Link>
        </Button>

        {step > 0 && (
          <>
            <Button icon={ArrowLeft} onClick={() => goTo(step - 1)} disabled={busy} className="hidden md:inline-flex">
              {t("actions.previous")}
            </Button>
            {/* On a phone the final step needs the width for its two decisions: the stepper goes back. */}
            {!(last && canSubmit) && (
              <IconButton icon={ArrowLeft} label={t("actions.previousStep")} variant="secondary" tooltip={false} onClick={() => goTo(step - 1)} disabled={busy} className="md:hidden" />
            )}
          </>
        )}

        {/* Saving is offered at every step: a product can be left half-filled. */}
        {(canSubmit || !last) && (
          <Button variant="secondary" loading={running === "draft"} disabled={busy} onClick={() => run("draft")} aria-label={saveLabel}>
            <Save className="hidden size-4 shrink-0 md:block" aria-hidden="true" />
            <span className="md:hidden">{isDraft ? t("actions.draftShort") : t("actions.saveShort")}</span>
            <span className="hidden md:inline">{saveLabel}</span>
          </Button>
        )}

        {!last ? (
          <Button variant="primary" trailingIcon={ArrowRight} onClick={() => goTo(step + 1)} disabled={busy}>
            {t("actions.next")}
          </Button>
        ) : canSubmit ? (
          <Button variant="primary" icon={Send} loading={running === "submit"} disabled={busy} onClick={() => run("submit")}>
            {t("actions.submit")}
          </Button>
        ) : (
          <Button variant="primary" icon={Save} loading={running === "draft"} disabled={busy} onClick={() => run("draft")}>
            {saveLabel}
          </Button>
        )}
      </FormActions>
      </div>

      <FormAside form={form} product={product} categories={categories.data ?? []} checks={canSubmit && !last ? checks : null} onComplete={complete} />
      </div>
    </form>
    </div>
  );
}

// ── Beside the steps, on a wide page ────────────────────────

/** The product as its card will show it in the catalogue, and what moderation still needs. */
function FormAside({
  form,
  product,
  categories,
  checks,
  onComplete,
}: {
  form: FormState;
  product?: ProductDetail;
  categories: ProductCategoryOption[];
  /** Null on the last step, which lists them itself, and for a product that cannot be submitted. */
  checks: ReadinessCheck[] | null;
  onComplete: (check: ReadinessCheck) => void;
}) {
  const t = useTranslations("vendorCatalog.form");
  const photos = keptPhotos(form);
  const cover = photos.find((photo) => photo.isMain) ?? photos[0] ?? null;
  const price = amountOf(form.price);
  const category = categories.find((item) => item.id === form.categoryIds[0])?.name;
  const reference = [product?.sku, category].filter(Boolean).join(" · ");
  const withVariants = form.hasVariants && form.variants.length > 0;
  // A stock not typed yet is not a stock of zero.
  const stock = withVariants ? form.variants.reduce((sum, variant) => sum + (Number(variant.stock) || 0), 0) : form.stock.trim() === "" ? null : Number(form.stock) || 0;

  return (
    <aside aria-label={t("aside.label")} className="hidden flex-col gap-4 @[65rem]/form:sticky @[65rem]/form:top-0 @[65rem]/form:flex">
      <Card>
        <Section title={t("aside.title")} description={t("aside.description")} headingLevel={3}>
          <div className="overflow-hidden rounded-control border border-border">
            <div className="relative aspect-[4/3] border-b border-border bg-surface-subtle">
              <ProductImage src={cover?.url ?? null} alt="" sizes="320px" fit="contain" caption />
            </div>
            <div className="flex flex-col items-start p-3">
              {/* A new product is stored as a draft. */}
              <StatusBadge domain="product" code={product?.status ?? "draft"} />
              <p className="mt-1.5 line-clamp-2 font-semibold break-words text-foreground">{form.name.trim() || missing(t("fields.name"))}</p>
              <p className="mt-0.5 max-w-full truncate text-label font-normal text-foreground-muted">{reference || t("aside.noCategory")}</p>
              <p className="mt-2 text-body">{price > 0 ? <Money francs={asFrancs(price)} className="text-section-title text-foreground" /> : missing(t("aside.noPrice"))}</p>
              <StockLine stock={stock} level={null} />
            </div>
          </div>
        </Section>
      </Card>

      {checks && (
        <Card>
          <Section title={t("readiness.title")} description={t("readiness.progress", { done: checks.filter((check) => check.done).length, total: checks.length })} headingLevel={3}>
            <ReadinessList checks={checks} onComplete={onComplete} />
          </Section>
        </Card>
      )}
    </aside>
  );
}

/** What moderation needs, ticked or not, with the way to the step that fills it. */
function ReadinessList({ checks, onComplete }: { checks: ReadinessCheck[]; onComplete: (check: ReadinessCheck) => void }) {
  const t = useTranslations("vendorCatalog.form.readiness");
  return (
    <ul className="flex flex-col gap-1">
      {checks.map((check) => (
        <li key={check.label} className="flex items-center justify-between gap-3 text-body">
          <span className="flex min-w-0 items-start gap-2">
            {check.done ? (
              <Check className="mt-0.5 size-4 shrink-0 text-success-icon" aria-hidden="true" />
            ) : (
              <Circle className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
            )}
            <span className={check.done ? "text-foreground" : "text-foreground-muted"}>
              {t(`checks.${check.label}`)}
              <span className="sr-only">{check.done ? t("done") : t("todo")}</span>
            </span>
          </span>
          {!check.done && (
            <Button size="compact" variant="quiet" onClick={() => onComplete(check)} aria-label={t("completeLabel", { label: t(`checks.${check.label}`) })}>
              {t("complete")}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

// ── Step 1: Informations ────────────────────────────────────

function StepInformations({
  form,
  set,
  errors,
  categories,
  categoriesLoading,
  categoriesFailed,
}: {
  form: FormState;
  set: SetField;
  errors: FormErrors;
  categories: ProductCategoryOption[];
  categoriesLoading: boolean;
  categoriesFailed: boolean;
}) {
  const tc = useTranslations("vendorCatalog");
  const t = useTranslations("vendorCatalog.form");
  return (
    <>
      <Card className="@container">
        <Section title={t("informations.title")} description={t("informations.description")} headingLevel={3}>
          <FormField id={FIELDS.name.id} label={t("fields.name")} required error={errors.name} hint={t("informations.nameHint")}>
            <Input value={form.name} maxLength={200} onChange={(event) => set("name", event.target.value)} autoComplete="off" />
          </FormField>

          <CategoryField value={form.categoryIds} onChange={(ids) => set("categoryIds", ids)} options={categories} loading={categoriesLoading} failed={categoriesFailed} error={errors.categoryIds} />

          <DescriptionField value={form.descriptionHtml} onChange={(html) => set("descriptionHtml", html)} error={errors.descriptionHtml} />
        </Section>
      </Card>

      <Card className="@container">
        <Section title={t("language.title")} description={t("language.description")} headingLevel={3}>
          <FormField id={FIELDS.sourceLocale.id} label={t("fields.sourceLocale")} required error={errors.sourceLocale} hint={t("language.hint")}>
            <Select
              value={form.sourceLocale}
              onChange={(event) => set("sourceLocale", event.target.value)}
              placeholder={form.sourceLocale ? undefined : t("language.choose")}
              options={SOURCE_LOCALES.map((code) => ({ value: code, label: isLocale(code) ? LOCALE_META[code].label : code.toUpperCase() }))}
            />
          </FormField>
          <Checkbox
            label={t("language.optOut")}
            description={t("language.optOutHint")}
            checked={form.translationOptOut}
            onChange={(event) => set("translationOptOut", event.target.checked)}
          />
        </Section>
      </Card>

      <Card className="@container">
        <Section title={t("shipping.title")} description={t("shipping.description")} headingLevel={3}>
          <div className="grid grid-cols-1 items-start gap-3 @md:grid-cols-2">
            <FormField id={FIELDS.weight.id} label={t("fields.weight")} error={errors.weight}>
              <div className="flex gap-2">
                <Input inputMode="decimal" value={form.weight} onChange={(event) => set("weight", event.target.value)} className="min-w-0 flex-1" />
                <Select
                  aria-label={t("shipping.weightUnit")}
                  value={form.weightUnit}
                  onChange={(event) => set("weightUnit", event.target.value as FormState["weightUnit"])}
                  options={[
                    { value: "g", label: t("shipping.grams") },
                    { value: "kg", label: t("shipping.kilograms") },
                  ]}
                  className="w-36"
                />
              </div>
            </FormField>
            <FormField label={t("shipping.origin")}>
              <Select value={form.originCountry} onChange={(event) => set("originCountry", event.target.value)} placeholder={t("shipping.originNone")} options={originCountryOptions(tc)} />
            </FormField>
          </div>
        </Section>
      </Card>
    </>
  );
}

function CategoryField({ value, onChange, options, loading, failed, error }: { value: string[]; onChange: (ids: string[]) => void; options: ProductCategoryOption[]; loading: boolean; failed: boolean; error?: string }) {
  const t = useTranslations("vendorCatalog.form.category");
  const selected = value.map((id) => options.find((option) => option.id === id) ?? { id, name: t("stored") });
  const choices = useMemo(() => options.map((option) => ({ value: option.id, label: option.name })), [options]);
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((other) => other !== id) : [...value, id]);

  return (
    <FormField
      id={FIELDS.categoryIds.id}
      label={t("label")}
      required
      error={error}
      hint={
        failed
          ? t("loadFailed")
          : value.length > 1
            ? t("firstIsMain")
            : t("hint")
      }
    >
      <div className="flex flex-col gap-2">
        {selected.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label={t("chosen")}>
            {selected.map((category, index) => (
              <li key={category.id} className="inline-flex items-center gap-1 rounded-pill border border-border bg-surface-subtle py-0.5 pr-1 pl-2.5 text-meta text-foreground">
                {category.name}
                {index === 0 && value.length > 1 && <span className="text-foreground-muted">{t("main")}</span>}
                <button
                  type="button"
                  aria-label={t("remove", { name: category.name })}
                  onClick={() => onChange(value.filter((id) => id !== category.id))}
                  className="flex size-5 items-center justify-center rounded-pill text-foreground-muted hover:bg-surface-hover hover:text-foreground touch:size-8"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {/* The catalogue has too many categories for a list to scroll: they are searched. */}
        <Combobox
          options={choices}
          selected={value}
          onToggle={toggle}
          listLabel={t("list")}
          placeholder={loading ? t("loading") : value.length === 0 ? t("search") : t("addAnother")}
          disabled={loading || failed}
          // The field is required, not the search typed in it.
          required={false}
          aria-required
        />
      </div>
    </FormField>
  );
}

/**
 * The description, laid out exactly like a `FormField`. The editable area is
 * not a form control: it carries its own name, hint and error.
 */
function DescriptionField({ value, onChange, error }: { value: string; onChange: (html: string) => void; error?: string }) {
  const t = useTranslations("vendorCatalog.form");
  const id = FIELDS.descriptionHtml.id;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p className="text-label text-foreground" aria-hidden="true">
        {t("fields.descriptionHtml")}
      </p>
      <RichTextEditor
        id={id}
        label={t("fields.descriptionHtml")}
        value={value}
        onChange={onChange}
        describedBy={error ? `${id}-error ${id}-hint` : `${id}-hint`}
        invalid={Boolean(error)}
        placeholder={t("informations.descriptionPlaceholder")}
      />
      <p id={`${id}-hint`} className="text-meta text-foreground-muted">
        {t("informations.descriptionHint")}
      </p>
      {/* Always mounted so that a message appearing later is announced. */}
      <p id={`${id}-error`} role="alert" className={cn("flex items-start gap-1 text-meta text-danger-fg", !error && "hidden")}>
        {error && (
          <>
            <AlertCircle className="mt-px size-3.5 shrink-0 text-danger-icon" aria-hidden="true" />
            <span>{error}</span>
          </>
        )}
      </p>
    </div>
  );
}

// ── Step 2: Photos ──────────────────────────────────────────

function StepPhotos({ form, setForm, productId, error }: { form: FormState; setForm: SetForm; productId?: string; error?: string }) {
  const t = useTranslations("vendorCatalog.form.photosStep");
  return (
    <Card className="@container" id={FIELDS.photos.id}>
      <Section title={t("title")} description={t("description")} headingLevel={3}>
        <PhotosField photos={form.photos} setForm={setForm} productId={productId} error={error} />
        <ul className="flex list-disc flex-col gap-0.5 pl-5 text-meta text-foreground-muted">
          <li>{t("tipBackground")}</li>
          <li>{t("tipDetails")}</li>
        </ul>
      </Section>
    </Card>
  );
}

// ── Step 3: Prix et stock ───────────────────────────────────

function StepPricing({ form, set, setForm, errors }: { form: FormState; set: SetField; setForm: SetForm; errors: FormErrors }) {
  const t = useTranslations("vendorCatalog.form");
  const id = useId();
  return (
    <>
      <Card className="@container">
        <Section title={t("steps.pricing")} headingLevel={3}>
          {/* Short figures go by pairs, on a phone too: less scrolling, same reading order. */}
          <div className="grid grid-cols-2 items-start gap-3">
            <FormField id={FIELDS.price.id} label={t("fields.price")} required error={errors.price} hint={form.hasVariants ? t("pricing.priceHintVariants") : undefined}>
              <Input inputMode="decimal" value={form.price} onChange={(event) => set("price", event.target.value)} suffix="FCFA" />
            </FormField>
            <FormField id={FIELDS.compareAtPrice.id} label={t("fields.compareAtPrice")} error={errors.compareAtPrice} hint={t("pricing.compareAtHint")}>
              <Input inputMode="decimal" value={form.compareAtPrice} onChange={(event) => set("compareAtPrice", event.target.value)} suffix="FCFA" />
            </FormField>
            {!form.hasVariants && (
              <FormField id={FIELDS.stock.id} label={t("fields.stock")} error={errors.stock} hint={t("pricing.stockHint")}>
                <Input inputMode="numeric" value={form.stock} onChange={(event) => set("stock", event.target.value)} />
              </FormField>
            )}
            <FormField id={FIELDS.lowStockThreshold.id} label={t("fields.lowStockThreshold")} error={errors.lowStockThreshold} hint={t("pricing.thresholdHint")}>
              <Input inputMode="numeric" value={form.lowStockThreshold} onChange={(event) => set("lowStockThreshold", event.target.value)} />
            </FormField>
            <FormField id={FIELDS.minOrderQuantity.id} label={t("fields.minOrderQuantity")} error={errors.minOrderQuantity} hint={t("pricing.minQuantityHint")} className={cn(!form.hasVariants && "col-span-2 @md:col-span-1")}>
              <Input inputMode="numeric" value={form.minOrderQuantity} onChange={(event) => set("minOrderQuantity", event.target.value)} />
            </FormField>
          </div>

          <Checkbox
            label={t("pricing.trackStock")}
            description={t("pricing.trackStockHint")}
            checked={form.trackStock}
            onChange={(event) => set("trackStock", event.target.checked)}
          />

          <Disclosure
            id={`${id}-tiers`}
            anchor={FIELDS.tiers.id}
            label={t("fields.tiers")}
            description={t("pricing.tiersHint")}
            checked={form.hasTiers}
            onCheckedChange={(checked) => setForm((current) => ({ ...current, hasTiers: checked }))}
          >
            <TiersEditor tiers={form.tiers} onChange={(tiers) => set("tiers", tiers)} error={errors.tiers} legend={t("pricing.tiersLegend")} />
          </Disclosure>
        </Section>
      </Card>

      <Card className="@container" id={FIELDS.axes.id}>
        <Section title={t("fields.variants")} description={t("pricing.variantsDescription")} headingLevel={3}>
          <Disclosure
            id={`${id}-variants`}
            label={t("pricing.hasVariants")}
            description={t("pricing.hasVariantsHint")}
            checked={form.hasVariants}
            onCheckedChange={(checked) => setForm((current) => ({ ...current, hasVariants: checked }))}
          >
            <VariantsField form={form} setForm={setForm} errors={errors} />
          </Disclosure>
        </Section>
      </Card>
    </>
  );
}

/** A switch that reveals what it turns on: the form stays short until asked. */
function Disclosure({
  id,
  anchor,
  label,
  description,
  checked,
  onCheckedChange,
  children,
}: {
  id: string;
  anchor?: string;
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div id={anchor} className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p id={`${id}-label`} className="text-body font-medium text-foreground">
            {label}
          </p>
          <p id={`${id}-hint`} className="text-meta text-foreground-muted">
            {description}
          </p>
        </div>
        <Switch checked={checked} onCheckedChange={onCheckedChange} aria-labelledby={`${id}-label`} aria-describedby={`${id}-hint`} aria-controls={`${id}-panel`} />
      </div>
      {checked && (
        <div id={`${id}-panel`} className="flex flex-col gap-3 border-t border-border pt-3">
          {children}
        </div>
      )}
    </div>
  );
}

// ── Step 4: Récapitulatif ───────────────────────────────────

/** One block of the summary, with the way back to its step. */
function ReviewBlock({ title, step, goTo, children }: { title: string; step: number; goTo: (step: number) => void; children: ReactNode }) {
  const t = useTranslations("vendorCatalog.form.review");
  return (
    <section className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-label font-medium text-foreground-muted">{title}</h4>
        <Button size="compact" variant="quiet" icon={Pencil} onClick={() => goTo(step)} aria-label={t("editLabel", { title })}>
          {t("edit")}
        </Button>
      </div>
      {children}
    </section>
  );
}

const missing = (text: string) => <span className="text-foreground-muted">{text}</span>;
const amountOf = (text: string) => Number(text.trim().replace(",", ".")) || 0;

function StepReview({
  form,
  categories,
  canSubmit,
  editing,
  saveLabel,
  isDraft,
  goTo,
  onComplete,
}: {
  form: FormState;
  categories: ProductCategoryOption[];
  canSubmit: boolean;
  editing: boolean;
  saveLabel: string;
  isDraft: boolean;
  goTo: (step: number) => void;
  onComplete: (check: ReadinessCheck) => void;
}) {
  const tc = useTranslations("vendorCatalog");
  const t = useTranslations("vendorCatalog.form");
  const photos = keptPhotos(form);
  const removed = form.photos.length - photos.length;
  const checks = readiness(form);
  const done = checks.filter((check) => check.done).length;
  const price = amountOf(form.price);
  const comparePrice = amountOf(form.compareAtPrice);
  const categoryNames = form.categoryIds.map((id) => categories.find((category) => category.id === id)?.name ?? t("category.stored"));
  const origin = isOriginCountry(form.originCountry) ? tc(`form.countries.${form.originCountry}`) : undefined;
  const withVariants = form.hasVariants && form.variants.length > 0;
  const totalStock = withVariants ? form.variants.reduce((sum, variant) => sum + (Number(variant.stock) || 0), 0) : Number(form.stock) || 0;

  return (
    <>
      <Card className="@container">
        <Section title={t("steps.review")} description={t("review.description")} headingLevel={3}>
          <div className="divide-y divide-border">
            <ReviewBlock title={t("steps.informations")} step={0} goTo={goTo}>
              <p className="text-section-title break-words text-foreground">{form.name.trim() || missing(t("review.noName"))}</p>
              <p className="text-body text-foreground">{categoryNames.length > 0 ? categoryNames.join(" · ") : missing(t("review.noCategory"))}</p>
              {plainText(form.descriptionHtml) ? (
                <div className="max-h-40 overflow-hidden rounded-control border border-border bg-surface-subtle p-3">
                  <RichText html={form.descriptionHtml} />
                </div>
              ) : (
                <p className="text-body">{missing(t("review.noDescription"))}</p>
              )}
              {(form.weight.trim() || origin) && (
                <p className="text-meta text-foreground-muted">
                  {[
                    form.weight.trim() ? t("review.weight", { weight: form.weight.trim(), unit: form.weightUnit }) : null,
                    origin ? t("review.origin", { country: origin }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </ReviewBlock>

            <ReviewBlock title={t("steps.photos")} step={1} goTo={goTo}>
              {photos.length > 0 ? (
                <ul className="flex flex-wrap gap-2" aria-label={t("review.photosKept")}>
                  {photos.map((photo, index) => (
                    <li key={photo.key} className={cn("relative size-16 overflow-hidden rounded-control border bg-surface-subtle", photo.isMain ? "border-primary ring-1 ring-primary" : "border-border")}>
                      <ProductImage src={photo.url} alt={t(photo.isMain ? "photos.altMain" : "photos.alt", { number: index + 1 })} sizes="64px" />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body">{missing(t("review.noPhoto"))}</p>
              )}
              {removed > 0 && (
                <p className="text-meta text-warning-fg">
                  {t("photos.willBeRemoved", { count: removed })}.
                </p>
              )}
            </ReviewBlock>

            <ReviewBlock title={t("steps.pricing")} step={2} goTo={goTo}>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 @md:grid-cols-3">
                <div>
                  <dt className="text-meta text-foreground-muted">{t("fields.price")}</dt>
                  <dd className="flex flex-wrap items-baseline gap-x-2 text-body text-foreground">
                    {price > 0 ? <Money francs={asFrancs(price)} className="text-section-title" /> : missing(t("review.notSet"))}
                    {comparePrice > 0 && (
                      <span className="text-meta text-foreground-muted line-through">
                        <Money francs={asFrancs(comparePrice)} />
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-meta text-foreground-muted">{t("fields.stock")}</dt>
                  <dd className="text-section-title text-foreground tabular-nums">
                    {t("review.units", { count: totalStock })}
                  </dd>
                </div>
                <div>
                  <dt className="text-meta text-foreground-muted">{t("fields.minOrderQuantity")}</dt>
                  <dd className="text-body text-foreground tabular-nums">{form.minOrderQuantity || "1"}</dd>
                </div>
              </dl>

              {withVariants && (
                <ul className="divide-y divide-border rounded-control border border-border" aria-label={t("fields.variants")}>
                  {form.variants.map((variant) => (
                    <li key={variant.id} className="flex items-baseline justify-between gap-3 px-3 py-1.5 text-body">
                      <span className="min-w-0 break-words text-foreground">{combinationLabel(variant.combination)}</span>
                      <span className="shrink-0 text-right text-foreground-muted tabular-nums">
                        {amountOf(variant.price) > 0 ? <Money francs={asFrancs(amountOf(variant.price))} className="text-foreground" /> : "—"} ·{" "}
                        {t("review.inStock", { stock: variant.stock || "0" })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {form.hasTiers && form.tiers.length > 0 && (
                <p className="text-meta text-foreground-muted">
                  {t("review.tiers", {
                    tiers: form.tiers
                      .map((tier) => t("review.tier", { quantity: tier.minQuantity, price: formatMoneyFromFrancs(amountOf(tier.price)) }))
                      .join(t("review.tierSeparator")),
                  })}
                </p>
              )}
            </ReviewBlock>
          </div>
        </Section>
      </Card>

      {canSubmit ? (
        <Card>
          <Section title={t("readiness.title")} description={t("readiness.progress", { done, total: checks.length })} headingLevel={3}>
            <ReadinessList checks={checks} onComplete={onComplete} />
            <p className="text-meta text-foreground-muted">
              <span className="font-medium text-foreground">{saveLabel}</span>{" "}
              {isDraft ? t("review.draftKeeps") : t("review.changesKeep")}{" "}
              <span className="font-medium text-foreground">{t("actions.submit")}</span> {t("review.submitSends")}
            </p>
          </Section>
        </Card>
      ) : (
        editing && <p className="text-meta text-foreground-muted">{t("review.statusUnchanged")}</p>
      )}
    </>
  );
}
