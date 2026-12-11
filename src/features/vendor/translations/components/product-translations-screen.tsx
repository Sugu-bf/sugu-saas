"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowLeft, Ban, Info, Languages, RotateCcw, SearchX, Send, Undo2 } from "@/components/icons";
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FormActions,
  FormField,
  PageHeader,
  Section,
  Select,
  Skeleton,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from "@/design-system";
import { ApiError } from "@/lib/http/api-error";
import { isOutcomeUnknown } from "@/lib/http/failure";
import { formatOrderDateTime } from "@/features/vendor/orders/components/order-bits";
import { useDescribeCatalogFailure } from "@/features/vendor/catalog/errors";
import { plainText } from "@/features/vendor/catalog/form/model";
import { RichText } from "@/features/vendor/catalog/form/rich-text";
import { RichTextEditor } from "@/features/vendor/catalog/form/rich-text-editor";
import {
  fieldKey,
  startingValue,
  type LocaleTranslations,
  type ProductTranslations,
  type ProposedField,
  type TranslationField,
  type TranslationItem,
} from "../contract";
import {
  useProductTranslations,
  useProposeTranslations,
  useResetTranslations,
  useUpdateTranslationSettings,
} from "../hooks";
import {
  FieldBadges,
  LocaleStatusBadge,
  fieldLabel,
  itemTitle,
  type TranslationsT,
} from "./badges";

// ============================================================
// Translations of one product (/vendor/products/{id}/translations),
// the page the daily e-mail links to.
//
// One tab per target language. Each text shows the original, read
// only, next to its translation, which the seller may correct. A
// correction is a PROPOSAL: Sugu checks it, and buyers keep seeing
// the published version until it is approved. Only the texts the
// seller changed are sent. Nothing is assumed: what the page shows
// after a write is the server's answer.
// ============================================================

/** Texts typed by the seller and not sent yet, by language then by field key. */
type Drafts = Record<string, Record<string, string>>;

/** A field with the block it belongs to. */
interface FieldRef {
  item: TranslationItem;
  field: TranslationField;
  key: string;
}

function fieldsOf(locale: LocaleTranslations): FieldRef[] {
  return locale.items.flatMap((item) =>
    item.fields.map((field) => ({ item, field, key: fieldKey(item.type, item.id, field.field) })),
  );
}

/** Plain length of a translation, as the server measures its limit. */
const lengthOf = (field: TranslationField, value: string) =>
  field.format === "html" ? plainText(value).length : value.trim().length;
const isBlank = (field: TranslationField, value: string) =>
  field.format === "html" ? plainText(value) === "" : value.trim() === "";

/** The language to open on: the first one with something to look at. */
function firstLocale(data: ProductTranslations): string {
  const needsLook = data.locales.find(
    (locale) => locale.counts.new + locale.counts.rejected + locale.counts.stale > 0,
  );
  return (needsLook ?? data.locales[0])?.locale ?? "";
}

export function ProductTranslationsScreen({ productId }: { productId: string }) {
  const t = useTranslations("vendorTranslations");
  const describeFailure = useDescribeCatalogFailure();
  const query = useProductTranslations(productId);

  if (query.data) return <Loaded productId={productId} data={query.data} />;
  if (!query.isError) return <ProductTranslationsLoading />;

  const failure = describeFailure(query.error);
  const back = (
    <Button asChild icon={ArrowLeft}>
      <Link href="/vendor/translations">{t("screen.backToOverview")}</Link>
    </Button>
  );
  return (
    <div className="sugu-ui mx-auto w-full max-w-6xl rounded-panel border border-border bg-surface">
      {failure.kind === "not_found" ? (
        <EmptyState
          icon={SearchX}
          title={t("screen.notFound")}
          description={t("screen.notFoundHint")}
          action={back}
        />
      ) : (
        <ErrorState
          title={t("screen.loadError")}
          description={failure.message}
          onRetry={() => query.refetch()}
          retrying={query.isFetching}
        />
      )}
    </div>
  );
}

export function ProductTranslationsLoading() {
  const t = useTranslations("vendorTranslations.screen");
  return (
    <div className="sugu-ui mx-auto flex w-full max-w-6xl flex-col gap-4" aria-busy="true">
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-7 w-72" />
      <Skeleton className="h-20 w-full rounded-panel" />
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-64 w-full rounded-panel" />
    </div>
  );
}

function Loaded({ productId, data }: { productId: string; data: ProductTranslations }) {
  const t = useTranslations("vendorTranslations");
  const [tab, setTab] = useState(() => firstLocale(data));
  const [drafts, setDrafts] = useState<Drafts>({});
  // Bumped when a language is answered again: its rich text editors start over from the answer.
  const [versions, setVersions] = useState<Record<string, number>>({});
  const current = data.locales.some((locale) => locale.locale === tab) ? tab : firstLocale(data);
  const sourceName =
    data.availableLocales.find((locale) => locale.code === data.sourceLocale)?.name ?? null;

  const settle = (locale: string) => {
    setDrafts((all) => {
      const rest = { ...all };
      delete rest[locale];
      return rest;
    });
    setVersions((all) => ({ ...all, [locale]: (all[locale] ?? 0) + 1 }));
  };

  return (
    <div className="sugu-ui @container/page mx-auto flex w-full max-w-6xl flex-col gap-4">
      <PageHeader
        title={t("screen.title", { name: data.product.name })}
        description={t("screen.description")}
        hideDescriptionOnPhone
        breadcrumbs={[
          { label: t("screen.products"), href: "/vendor/products" },
          { label: data.product.name, href: `/vendor/products/${data.product.id}` },
          { label: t("screen.breadcrumb") },
        ]}
        secondaryActions={[
          { label: t("screen.overview"), icon: Languages, href: "/vendor/translations" },
        ]}
      />

      <Alert tone="info" title={t("screen.review.title")}>
        {t("screen.review.body")}
      </Alert>

      {data.optOut ? (
        <Alert tone="info" title={t("screen.optedOut.title")}>
          {t("screen.optedOut.body")}
        </Alert>
      ) : (
        !data.autoTranslated && (
          <Alert tone="info" title={t("screen.offline.title")}>
            {t("screen.offline.body")}
          </Alert>
        )
      )}

      <SettingsCard productId={productId} data={data} />

      {data.locales.length === 0 ? (
        <Card>
          <EmptyState
            icon={Languages}
            title={t("screen.noLocales")}
            description={t("screen.noLocalesHint")}
          />
        </Card>
      ) : (
        <Tabs value={current} onValueChange={setTab}>
          <TabsList label={t("screen.localesLabel")}>
            {data.locales.map((locale) => (
              <TabsTrigger key={locale.locale} value={locale.locale} lang={locale.locale}>
                {locale.name}
              </TabsTrigger>
            ))}
          </TabsList>
          {data.locales.map((locale) => (
            <TabsContent key={locale.locale} value={locale.locale}>
              <LocalePanel
                productId={productId}
                locale={locale}
                sourceLocale={data.sourceLocale}
                sourceName={sourceName}
                optOut={data.optOut}
                version={versions[locale.locale] ?? 0}
                drafts={drafts[locale.locale] ?? {}}
                onDraft={(key, value) =>
                  setDrafts((all) => ({
                    ...all,
                    [locale.locale]: { ...all[locale.locale], [key]: value },
                  }))
                }
                onDiscard={() => settle(locale.locale)}
                onAnswered={() => settle(locale.locale)}
              />
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}

// ── Settings ────────────────────────────────────────────────

function SettingsCard({ productId, data }: { productId: string; data: ProductTranslations }) {
  const t = useTranslations("vendorTranslations.settings");
  const describeFailure = useDescribeCatalogFailure();
  const settings = useUpdateTranslationSettings(productId);
  const [source, setSource] = useState(data.sourceLocale ?? "");
  const [stored, setStored] = useState(data.sourceLocale);
  // The answer of a write (or a refetch) is the truth: the choice follows it.
  if (stored !== data.sourceLocale) {
    setStored(data.sourceLocale);
    setSource(data.sourceLocale ?? "");
  }
  const [confirmOptOut, setConfirmOptOut] = useState(false);

  async function save(change: { sourceLocale?: string; optOut?: boolean }) {
    try {
      await settings.mutateAsync(change);
      toast.success(t("saved"));
    } catch (error) {
      toast.error(isOutcomeUnknown(error) ? t("uncertain") : describeFailure(error).message);
      throw error;
    }
  }

  const sourceChanged = source !== "" && source !== (data.sourceLocale ?? "");

  return (
    <Card className="@container">
      <Section title={t("title")} description={t("description")} headingLevel={2}>
        <div className="grid items-start gap-4 @2xl:grid-cols-2">
          <form
            className="flex flex-col gap-2"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (sourceChanged) void save({ sourceLocale: source }).catch(() => undefined);
            }}
          >
            <FormField
              id="translation-source-locale"
              label={t("sourceLocale")}
              hint={t("sourceHint")}
            >
              <Select
                value={source}
                onChange={(event) => setSource(event.target.value)}
                placeholder={data.sourceLocale ? undefined : t("detect")}
                options={data.availableLocales.map((locale) => ({
                  value: locale.code,
                  label: locale.name,
                }))}
                disabled={settings.isPending}
              />
            </FormField>
            {sourceChanged && (
              <Button
                type="submit"
                size="compact"
                className="self-start"
                loading={settings.isPending && settings.variables?.sourceLocale !== undefined}
              >
                {t("saveSource")}
              </Button>
            )}
          </form>

          <div className="flex items-start justify-between gap-3 rounded-control border border-border px-3 py-2.5">
            <span className="min-w-0">
              <span
                id="translation-opt-out-label"
                className="block text-body font-medium text-foreground"
              >
                {t("optOut")}
              </span>
              <span id="translation-opt-out-hint" className="block text-meta text-foreground-muted">
                {t("optOutHint")}
              </span>
            </span>
            <Switch
              checked={data.optOut}
              disabled={settings.isPending}
              aria-labelledby="translation-opt-out-label"
              aria-describedby="translation-opt-out-hint"
              onCheckedChange={(checked) => {
                if (checked) setConfirmOptOut(true);
                else void save({ optOut: false }).catch(() => undefined);
              }}
            />
          </div>
        </div>
      </Section>

      <ConfirmDialog
        open={confirmOptOut}
        onOpenChange={setConfirmOptOut}
        title={t("optOutDialog.title")}
        description={t("optOutDialog.description")}
        confirmLabel={t("optOutDialog.confirm")}
        confirmIcon={Ban}
        tone="danger"
        onConfirm={() => save({ optOut: true })}
      />
    </Card>
  );
}

// ── One language ────────────────────────────────────────────

interface LocalePanelProps {
  productId: string;
  locale: LocaleTranslations;
  sourceLocale: string | null;
  sourceName: string | null;
  optOut: boolean;
  version: number;
  drafts: Record<string, string>;
  onDraft: (key: string, value: string) => void;
  onDiscard: () => void;
  onAnswered: () => void;
}

function LocalePanel({
  productId,
  locale,
  sourceLocale,
  sourceName,
  optOut,
  version,
  drafts,
  onDraft,
  onDiscard,
  onAnswered,
}: LocalePanelProps) {
  const t = useTranslations("vendorTranslations");
  const uiLocale = useLocale();
  const describeFailure = useDescribeCatalogFailure();
  const propose = useProposeTranslations(productId);
  const reset = useResetTranslations(productId);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const fields = useMemo(() => fieldsOf(locale), [locale]);
  const valueOf = (ref: FieldRef) => drafts[ref.key] ?? startingValue(ref.field);
  const changed = fields.filter(
    (ref) => ref.key in drafts && drafts[ref.key] !== startingValue(ref.field),
  );
  const { counts } = locale;
  const resettable = counts.human + counts.pending + counts.rejected > 0;
  const busy = propose.isPending || reset.isPending;

  function edit(ref: FieldRef, value: string) {
    onDraft(ref.key, value);
    if (errors[ref.key]) {
      setErrors((all) => {
        const rest = { ...all };
        delete rest[ref.key];
        return rest;
      });
    }
  }

  function check(): Record<string, string> {
    const found: Record<string, string> = {};
    for (const ref of changed) {
      const value = drafts[ref.key];
      if (isBlank(ref.field, value)) found[ref.key] = t("screen.errors.empty");
      else if (ref.field.max !== null && lengthOf(ref.field, value) > ref.field.max)
        found[ref.key] = t("screen.errors.tooLong", { max: ref.field.max });
    }
    return found;
  }

  async function submit() {
    if (busy || changed.length === 0) return;
    const found = check();
    setFailure(null);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    // The refusals name the entries by their rank in what was sent.
    const targets = changed;
    const sent: ProposedField[] = targets.map((ref) => ({
      type: ref.item.type,
      id: ref.item.id,
      field: ref.field.field,
      value: ref.field.format === "html" ? drafts[ref.key] : drafts[ref.key].trim(),
    }));
    try {
      await propose.mutateAsync({ locale: locale.locale, fields: sent });
      setErrors({});
      onAnswered();
      toast.success(t("screen.submitted"));
    } catch (error) {
      if (isOutcomeUnknown(error)) {
        setFailure(t("screen.errors.uncertain"));
        return;
      }
      if (error instanceof ApiError && error.isValidation) {
        const byField: Record<string, string> = {};
        const general: string[] = [];
        for (const [path, messages] of Object.entries(error.errors)) {
          const index = /^fields\.(\d+)\./.exec(path)?.[1];
          const target = index === undefined ? undefined : targets[Number(index)];
          if (target && messages[0]) byField[target.key] ??= messages[0];
          else if (messages[0]) general.push(messages[0]);
        }
        setErrors(byField);
        setFailure(
          general[0] ??
            (Object.keys(byField).length > 0
              ? t("screen.errors.summary")
              : describeFailure(error).message),
        );
        return;
      }
      setFailure(describeFailure(error).message);
    }
  }

  async function resetToMachine() {
    try {
      await reset.mutateAsync(locale.locale);
      setErrors({});
      setFailure(null);
      onAnswered();
      toast.success(t("screen.resetDone"));
    } catch (error) {
      toast.error(
        isOutcomeUnknown(error) ? t("screen.errors.uncertain") : describeFailure(error).message,
      );
      throw error;
    }
  }

  const sourceLabel = sourceName ?? t("screen.sourceUnknown");

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="flex flex-wrap items-center gap-2 text-section-title text-foreground">
              <span lang={locale.locale}>{locale.name}</span>
              <LocaleStatusBadge status={locale.status} />
            </p>
            <p className="text-body text-foreground-muted">
              {t("screen.counts", { published: counts.published, fields: counts.fields })}
              {counts.pending > 0 && <> · {t("screen.pendingCount", { count: counts.pending })}</>}
              {counts.rejected > 0 && (
                <> · {t("screen.rejectedCount", { count: counts.rejected })}</>
              )}
            </p>
            {locale.task?.status === "done" && locale.task.completedAt && (
              <p className="text-meta text-foreground-muted">
                {t("screen.task.done", {
                  date: formatOrderDateTime(locale.task.completedAt, uiLocale),
                })}
              </p>
            )}
            {locale.status === "in_progress" && (
              <p className="text-meta text-foreground-muted">{t("screen.task.inProgress")}</p>
            )}
            {locale.status === "failed" && (
              <p className="text-meta text-danger-fg">{t("screen.task.failed")}</p>
            )}
          </div>
          {resettable && (
            <Button
              size="compact"
              icon={RotateCcw}
              onClick={() => setConfirmReset(true)}
              disabled={busy}
            >
              {t("screen.reset")}
            </Button>
          )}
        </div>
      </Card>

      {failure && (
        <Alert tone="danger" title={t("screen.errors.title")}>
          {failure}
        </Alert>
      )}

      {locale.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Info}
            title={t("screen.noItems")}
            description={t("screen.noItemsHint")}
          />
        </Card>
      ) : (
        locale.items.map((item) => (
          <Card key={`${item.type}:${item.id}`} className="@container">
            <Section title={itemTitle(t, item)} aria-label={itemTitle(t, item)} headingLevel={3}>
              <ul className="flex flex-col">
                {item.fields.map((field) => {
                  const ref = { item, field, key: fieldKey(item.type, item.id, field.field) };
                  return (
                    <FieldRow
                      key={ref.key}
                      t={t}
                      refKey={`${ref.key}#${version}`}
                      type={item.type}
                      field={field}
                      value={valueOf(ref)}
                      error={errors[ref.key]}
                      sourceLocale={sourceLocale}
                      sourceLabel={sourceLabel}
                      targetLocale={locale.locale}
                      targetLabel={locale.name}
                      disabled={busy}
                      onChange={(value) => edit(ref, value)}
                    />
                  );
                })}
              </ul>
            </Section>
          </Card>
        ))
      )}

      {locale.items.length > 0 && (
        <FormActions sticky>
          <p
            className="hidden min-w-0 flex-1 text-meta text-foreground-muted md:block"
            aria-live="polite"
          >
            {changed.length > 0
              ? t("screen.changedCount", { count: changed.length })
              : optOut
                ? t("screen.noChangesOptedOut")
                : t("screen.noChanges")}
          </p>
          {changed.length > 0 && (
            <Button
              variant="quiet"
              icon={Undo2}
              onClick={() => {
                setErrors({});
                setFailure(null);
                onDiscard();
              }}
              disabled={busy}
            >
              {t("screen.discard")}
            </Button>
          )}
          <Button
            variant="primary"
            icon={Send}
            loading={propose.isPending}
            disabled={busy || changed.length === 0}
            onClick={() => void submit()}
          >
            {t("screen.submit")}
          </Button>
        </FormActions>
      )}

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={t("screen.resetDialog.title", { language: locale.name })}
        description={t("screen.resetDialog.description")}
        confirmLabel={t("screen.resetDialog.confirm")}
        confirmIcon={RotateCcw}
        tone="danger"
        onConfirm={resetToMachine}
      />
    </div>
  );
}

interface FieldRowProps {
  t: TranslationsT;
  /** Identity of the editor: changes when the server answered, so a rich editor starts over. */
  refKey: string;
  /** Family of the block the field belongs to (`products`, `product_options`…). */
  type: string;
  field: TranslationField;
  value: string;
  error?: string;
  sourceLocale: string | null;
  sourceLabel: string;
  targetLocale: string;
  targetLabel: string;
  disabled: boolean;
  onChange: (value: string) => void;
}

function FieldRow({
  t,
  refKey,
  type,
  field,
  value,
  error,
  sourceLocale,
  sourceLabel,
  targetLocale,
  targetLabel,
  disabled,
  onChange,
}: FieldRowProps) {
  const name = fieldLabel(t, field.field, type);
  const id = `translation-${refKey.replace(/[^A-Za-z0-9_-]/g, "-")}`;
  const pending = field.draft?.status === "pending";
  const rejected = field.draft?.status === "rejected";
  const hintParts: string[] = [];
  if (pending) hintParts.push(t("screen.pendingHint"));
  if (field.stale) hintParts.push(t("screen.staleHint"));
  if (field.max !== null)
    hintParts.push(t("screen.length", { count: lengthOf(field, value), max: field.max }));
  const hint = hintParts.join(" ");
  const translationLabel = t("screen.translationOf", { field: name, language: targetLabel });

  return (
    <li className="grid gap-3 border-t border-border py-4 first:border-t-0 first:pt-0 last:pb-0 @3xl:grid-cols-2">
      <div className="flex flex-wrap items-center justify-between gap-2 @3xl:col-span-2">
        <h4 className="text-body font-semibold text-foreground">{name}</h4>
        <FieldBadges field={field} />
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="text-label text-foreground-muted">
          {t("screen.original", { language: sourceLabel })}
        </p>
        <div
          lang={sourceLocale ?? undefined}
          aria-label={t("screen.originalOf", { field: name })}
          className="max-h-80 overflow-y-auto rounded-control border border-border bg-surface-subtle px-3 py-2 text-body break-words text-foreground"
        >
          {field.format === "html" ? (
            <RichText html={field.original} />
          ) : (
            <span className="whitespace-pre-wrap">{field.original}</span>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        {field.format === "html" ? (
          <div className="flex min-w-0 flex-col gap-1.5" lang={targetLocale}>
            <p className="text-label text-foreground" aria-hidden="true">
              {t("screen.translation", { language: targetLabel })}
            </p>
            <RichTextEditor
              key={refKey}
              id={id}
              label={translationLabel}
              value={value}
              onChange={onChange}
              describedBy={
                [error ? `${id}-error` : null, hint ? `${id}-hint` : null]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              invalid={Boolean(error)}
            />
            {error && (
              <p id={`${id}-error`} className="text-meta text-danger-fg">
                {error}
              </p>
            )}
            {hint && (
              <p id={`${id}-hint`} className="text-meta text-foreground-muted">
                {hint}
              </p>
            )}
          </div>
        ) : (
          <FormField
            id={id}
            label={t("screen.translation", { language: targetLabel })}
            error={error}
            hint={hint || undefined}
          >
            <Textarea
              lang={targetLocale}
              aria-label={translationLabel}
              value={value}
              rows={field.max !== null && field.max <= 255 ? 2 : 5}
              disabled={disabled}
              onChange={(event) => onChange(event.target.value)}
            />
          </FormField>
        )}

        {pending && field.value !== null && field.format === "text" && (
          <p className="text-meta text-foreground-muted">
            {t("screen.publishedNow")}{" "}
            <span lang={targetLocale} className="text-foreground">
              {field.value}
            </span>
          </p>
        )}

        {rejected && (
          <Alert tone="danger" title={t("screen.rejected.title")}>
            {field.draft?.rejectionReason
              ? t("screen.rejected.reason", { reason: field.draft.rejectionReason })
              : t("screen.rejected.noReason")}
          </Alert>
        )}
      </div>
    </li>
  );
}
