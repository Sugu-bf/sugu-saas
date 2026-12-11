"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Minus, Package, Plus, Search, ShoppingCart, Trash2, UserRound, X } from "@/components/icons";
import {
  Alert,
  Button,
  Card,
  DescriptionList,
  ErrorState,
  FormErrorSummary,
  FormField,
  IconButton,
  Input,
  Money,
  PageHeader,
  Radio,
  RadioGroup,
  Section,
  Select,
  Skeleton,
  StepActions,
  Stepper,
  Textarea,
  type StepDefinition,
} from "@/design-system";
import { useIdempotencyKey } from "@/lib/utils/use-idempotency-key";
import { useDescribeOrderFailure } from "@/features/vendor/orders/errors";
import {
  useCreateSale,
  useSaleAgencies,
  useSaleCustomerSearch,
  useSaleProductSearch,
} from "@/features/vendor/orders/hooks";
import {
  EMPTY_SALE,
  SALE_FIELD_STEP,
  SALE_STEPS,
  buildSaleRequest,
  computeSaleTotals,
  saleFieldOfApiError,
  validateSale,
  type DiscountKind,
  type SaleAgency,
  type SaleCustomer,
  type SaleDraft,
  type SaleProduct,
  type SaleStep,
  type SaleTotals,
} from "@/features/vendor/orders/sale";

/** Anchors of the fields, for the error summary; the label is `sale.fields.<name>`. */
const FIELD_IDS = {
  lines: "sale-product-search",
  discount: "sale-discount",
  customer: "sale-customer-search",
  customerName: "sale-customer-name",
  customerPhone: "sale-customer-phone",
  customerEmail: "sale-customer-email",
  agency: "sale-agency",
  addressLine: "sale-address",
} as const;

export function CreateOrderForm() {
  const t = useTranslations("vendorOrders");
  const describeFailure = useDescribeOrderFailure();
  const STEPS: StepDefinition[] = SALE_STEPS.map((id) => ({ id, label: t(`sale.steps.${id}`) }));
  const FIELDS: Record<string, { label: string; id?: string }> = Object.fromEntries(
    (Object.keys(FIELD_IDS) as (keyof typeof FIELD_IDS)[]).map((name) => [
      name,
      { label: t(`sale.fields.${name}`), id: FIELD_IDS[name] },
    ]),
  );
  const router = useRouter();
  const [draft, setDraft] = useState<SaleDraft>(EMPTY_SALE);
  const [stepIndex, setStepIndex] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const create = useCreateSale();
  // One key for the life of this form: a retry replays, it does not duplicate.
  const idempotencyKey = useIdempotencyKey();

  const step = SALE_STEPS[stepIndex];
  const totals = computeSaleTotals(draft);
  const update = (patch: Partial<SaleDraft>) => setDraft((current) => ({ ...current, ...patch }));

  /** Drop the errors of the fields being edited: they are re-checked on "Suivant". */
  function clearErrors(...keys: string[]) {
    setErrors((current) => {
      if (!keys.some((key) => key in current)) return current;
      const next = { ...current };
      for (const key of keys) delete next[key];
      return next;
    });
  }

  function goTo(index: number) {
    setStepIndex(index);
    window.scrollTo({ top: 0 });
  }

  function next() {
    const found = validateSale(draft, t, step);
    setErrors(found);
    if (Object.keys(found).length === 0) goTo(stepIndex + 1);
  }

  /** Show the step that holds the first error. */
  function showErrors(found: Record<string, string>) {
    setErrors(found);
    const first = Object.keys(found).map((key) => SALE_FIELD_STEP[key]).find(Boolean);
    if (first) goTo(SALE_STEPS.indexOf(first));
  }

  async function submit() {
    if (create.isPending) return;
    setSubmitError(null);

    const found = validateSale(draft, t);
    if (Object.keys(found).length > 0) return showErrors(found);

    try {
      const sale = await create.mutateAsync({ request: buildSaleRequest(draft), idempotencyKey: idempotencyKey() });
      toast.success(sale.reference ? t("sale.savedWithReference", { reference: sale.reference }) : t("sale.saved"));
      router.push(`/vendor/orders/${sale.id}`);
    } catch (error) {
      const failure = describeFailure(error);
      const fieldErrors: Record<string, string> = {};
      for (const [path, message] of Object.entries(failure.fields)) {
        const field = saleFieldOfApiError(path);
        if (field && !fieldErrors[field]) fieldErrors[field] = message;
      }
      if (Object.keys(fieldErrors).length > 0) showErrors(fieldErrors);
      else setSubmitError(failure.message);
    }
  }

  const errorSteps = [...new Set(Object.keys(errors).map((key) => SALE_FIELD_STEP[key]).filter(Boolean))];

  return (
    <div className="sugu-ui mx-auto flex w-full max-w-6xl flex-col gap-4">
      <PageHeader
        title={t("list.newSale")}
        description={t("sale.description")}
        breadcrumbs={[{ label: t("list.title"), href: "/vendor/orders" }, { label: t("list.newSale") }]}
      />

      <Stepper steps={STEPS} currentStep={stepIndex} errorSteps={errorSteps} label={t("sale.stepsLabel")} />

      <FormErrorSummary errors={errors} fields={FIELDS} />
      {submitError && (
        <Alert tone="danger" title={t("sale.submitFailed")}>
          {submitError}
        </Alert>
      )}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-3 lg:items-start">
        <div className="flex flex-col gap-4 lg:col-span-2">
          {step === "items" && (
            <ItemsStep
              draft={draft}
              totals={totals}
              errors={errors}
              onChange={(patch) => {
                update(patch);
                clearErrors("lines", "discount");
              }}
            />
          )}
          {step === "customer" && (
            <CustomerStep
              draft={draft}
              errors={errors}
              onChange={(patch) => {
                update(patch);
                clearErrors("customer", "customerName", "customerPhone", "customerEmail");
              }}
            />
          )}
          {step === "delivery" && (
            <DeliveryStep
              draft={draft}
              errors={errors}
              onChange={(patch) => {
                update(patch);
                clearErrors("agency", "addressLine");
              }}
            />
          )}
          {step === "review" && <ReviewStep draft={draft} totals={totals} onEdit={(target) => goTo(SALE_STEPS.indexOf(target))} />}
        </div>

        {step !== "review" && (
          <Card className="hidden lg:sticky lg:top-4 lg:block">
            <Section title={t("sale.amount")} headingLevel={2}>
              <TotalsList totals={totals} />
            </Section>
          </Card>
        )}
      </div>

      <StepActions
        isFirstStep={stepIndex === 0}
        isLastStep={step === "review"}
        onPrevious={() => goTo(stepIndex - 1)}
        onNext={next}
        onSubmit={submit}
        submitLabel={t("sale.submit")}
        submitIcon={ShoppingCart}
        submitting={create.isPending}
        sticky
      />
    </div>
  );
}

// ── Shared ──────────────────────────────────────────────────

function TotalsList({ totals }: { totals: SaleTotals }) {
  const t = useTranslations("vendorOrders.sale");
  return (
    <DescriptionList
      items={[
        {
          label: t("totals.items", { count: totals.itemCount }),
          value: <Money francs={totals.subtotalFrancs} />,
        },
        ...(totals.discountFrancs > 0 ? [{ label: t("fields.discount"), value: <Money francs={-totals.discountFrancs} /> }] : []),
        { label: t("totals.toCollect"), value: <Money francs={totals.totalFrancs} className="text-section-title" /> },
      ]}
    />
  );
}

interface StepProps {
  draft: SaleDraft;
  errors: Record<string, string>;
  onChange: (patch: Partial<SaleDraft>) => void;
}

function Thumbnail({ src }: { src: string | null }) {
  return (
    <div className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-control border border-border bg-surface-subtle">
      {src ? (
        <Image src={src} alt="" fill sizes="40px" className="object-cover" />
      ) : (
        <Package className="size-5 text-foreground-subtle" aria-hidden="true" />
      )}
    </div>
  );
}

// ── Step 1: items ───────────────────────────────────────────

function ItemsStep({ draft, totals, errors, onChange }: StepProps & { totals: SaleTotals }) {
  const t = useTranslations("vendorOrders");
  const describeFailure = useDescribeOrderFailure();
  const [search, setSearch] = useState("");
  const results = useSaleProductSearch(search);
  const searching = search.trim().length >= 2;
  const inCart = new Set(draft.lines.map((line) => line.productId));

  function add(product: SaleProduct) {
    onChange({
      lines: [
        ...draft.lines,
        {
          productId: product.id,
          name: product.name,
          sku: product.sku,
          imageUrl: product.imageUrl,
          unitPriceFrancs: product.priceFrancs,
          quantity: 1,
          stock: product.stock,
        },
      ],
    });
  }

  function setQuantity(productId: string, quantity: number) {
    onChange({
      lines: draft.lines.map((line) =>
        line.productId === productId ? { ...line, quantity: Math.max(1, Math.min(line.stock, quantity)) } : line,
      ),
    });
  }

  return (
    <>
      <Card>
        <Section title={t("sale.items.addTitle")} description={t("sale.items.addDescription")}>
          <FormField label={t("sale.items.searchLabel")} hideLabel id="sale-product-search" error={errors.lines}>
            <Input
              type="search"
              leadingIcon={Search}
              placeholder={t("sale.items.searchPlaceholder")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              autoComplete="off"
            />
          </FormField>

          {searching && (
            <div aria-live="polite">
              {results.isError ? (
                <ErrorState
                  title={t("sale.searchFailed")}
                  description={describeFailure(results.error).message}
                  onRetry={() => results.refetch()}
                  retrying={results.isFetching}
                />
              ) : results.isPending ? (
                <div className="flex flex-col gap-2" role="status" aria-label={t("sale.searching")}>
                  <Skeleton className="h-12" />
                  <Skeleton className="h-12" />
                </div>
              ) : results.data.length === 0 ? (
                <p className="text-body text-foreground-muted">{t("sale.items.noMatch", { search: search.trim() })}</p>
              ) : (
                <ul className="divide-y divide-border rounded-control border border-border">
                  {results.data.map((product) => {
                    const added = inCart.has(product.id);
                    const unavailable = product.stock <= 0;
                    return (
                      <li key={product.id} className="flex items-center gap-3 px-3 py-2">
                        <Thumbnail src={product.imageUrl} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-body font-medium text-foreground">{product.name}</p>
                          <p className="text-meta text-foreground-muted tabular-nums">
                            <Money francs={product.priceFrancs} /> ·{" "}
                            {unavailable ? t("sale.items.outOfStock") : t("sale.items.inStock", { count: product.stock })}
                          </p>
                        </div>
                        <Button
                          size="compact"
                          icon={Plus}
                          disabled={added || unavailable}
                          onClick={() => add(product)}
                          aria-label={t("sale.items.addProduct", { name: product.name })}
                        >
                          {added ? t("sale.items.added") : t("sale.items.add")}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </Section>
      </Card>

      <Card>
        <Section title={t("sale.items.linesTitle")}>
          {draft.lines.length === 0 ? (
            <p className="text-body text-foreground-muted">{t("sale.items.noLines")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {draft.lines.map((line) => (
                <li key={line.productId} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <Thumbnail src={line.imageUrl} />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-body font-medium break-words text-foreground">{line.name}</p>
                    <p className="text-meta text-foreground-muted tabular-nums">
                      {t.rich("sale.items.unitPrice", {
                        price: () => <Money francs={line.unitPriceFrancs} />,
                        stock: line.stock,
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <IconButton
                      icon={Minus}
                      variant="secondary"
                      label={t("sale.items.decrease", { name: line.name })}
                      tooltip={false}
                      disabled={line.quantity <= 1}
                      onClick={() => setQuantity(line.productId, line.quantity - 1)}
                    />
                    <span
                      className="w-8 text-center text-body font-medium text-foreground tabular-nums"
                      aria-label={t("sale.items.quantity", { name: line.name, quantity: line.quantity })}
                    >
                      {line.quantity}
                    </span>
                    <IconButton
                      icon={Plus}
                      variant="secondary"
                      label={t("sale.items.increase", { name: line.name })}
                      tooltip={false}
                      disabled={line.quantity >= line.stock}
                      onClick={() => setQuantity(line.productId, line.quantity + 1)}
                    />
                  </div>
                  <Money
                    francs={line.unitPriceFrancs * line.quantity}
                    className="w-28 text-right text-body font-medium text-foreground"
                  />
                  <IconButton
                    icon={Trash2}
                    label={t("sale.items.remove", { name: line.name })}
                    onClick={() => onChange({ lines: draft.lines.filter((other) => other.productId !== line.productId) })}
                  />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </Card>

      <Card>
        <Section title={t("sale.fields.discount")} description={t("sale.discount.description")}>
          <div className="grid gap-3 md:grid-cols-2">
            <FormField label={t("sale.discount.kind")}>
              <Select
                value={draft.discountKind}
                onChange={(event) => onChange({ discountKind: event.target.value as DiscountKind })}
                options={[
                  { value: "amount", label: t("sale.discount.amount") },
                  { value: "percent", label: t("sale.discount.percent") },
                ]}
              />
            </FormField>
            <FormField label={t("sale.fields.discount")} id="sale-discount" error={errors.discount}>
              <Input
                inputMode="numeric"
                placeholder="0"
                suffix={draft.discountKind === "percent" ? "%" : "FCFA"}
                value={draft.discountInput}
                onChange={(event) => onChange({ discountInput: event.target.value })}
              />
            </FormField>
          </div>
          <div className="lg:hidden">
            <TotalsList totals={totals} />
          </div>
        </Section>
      </Card>
    </>
  );
}

// ── Step 2: customer ────────────────────────────────────────

function CustomerStep({ draft, errors, onChange }: StepProps) {
  const t = useTranslations("vendorOrders");
  const describeFailure = useDescribeOrderFailure();
  const [search, setSearch] = useState("");
  const results = useSaleCustomerSearch(search);
  const searching = search.trim().length >= 2;

  function choose(customer: SaleCustomer) {
    onChange({ customer });
    setSearch("");
  }

  return (
    <Card>
      <Section title={t("sale.fields.customer")}>
        <RadioGroup
          label={t("sale.customer.question")}
          value={draft.customerMode}
          onValueChange={(value) => onChange({ customerMode: value as SaleDraft["customerMode"] })}
        >
          <Radio value="existing" label={t("sale.customer.existing")} />
          <Radio value="new" label={t("sale.customer.new")} description={t("sale.customer.newDescription")} />
        </RadioGroup>

        {draft.customerMode === "existing" ? (
          draft.customer ? (
            <div className="flex items-center gap-3 rounded-control border border-border bg-surface-subtle px-3 py-2">
              <UserRound className="size-5 shrink-0 text-foreground-subtle" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-medium text-foreground">{draft.customer.name || t("sale.unnamedCustomer")}</p>
                <p className="truncate text-meta text-foreground-muted tabular-nums">
                  {draft.customer.phone ?? draft.customer.email ?? t("sale.customer.noContact")}
                </p>
              </div>
              <Button size="compact" icon={X} onClick={() => onChange({ customer: null })}>
                {t("sale.customer.change")}
              </Button>
            </div>
          ) : (
            <>
              <FormField label={t("sale.customer.searchLabel")} id="sale-customer-search" error={errors.customer}>
                <Input
                  type="search"
                  leadingIcon={Search}
                  placeholder={t("sale.customer.searchPlaceholder")}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  autoComplete="off"
                />
              </FormField>
              {searching && (
                <div aria-live="polite">
                  {results.isError ? (
                    <ErrorState
                      title={t("sale.searchFailed")}
                      description={describeFailure(results.error).message}
                      onRetry={() => results.refetch()}
                      retrying={results.isFetching}
                    />
                  ) : results.isPending ? (
                    <Skeleton className="h-12" role="status" aria-label={t("sale.searching")} />
                  ) : results.data.length === 0 ? (
                    <p className="text-body text-foreground-muted">
                      {t("sale.customer.noMatch", { search: search.trim() })}
                    </p>
                  ) : (
                    <ul className="divide-y divide-border rounded-control border border-border">
                      {results.data.map((customer) => (
                        <li key={customer.id} className="flex items-center gap-3 px-3 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-body font-medium text-foreground">{customer.name || t("sale.unnamedCustomer")}</p>
                            <p className="truncate text-meta text-foreground-muted tabular-nums">
                              {customer.phone ?? customer.email ?? t("sale.customer.noContact")}
                            </p>
                          </div>
                          <Button size="compact" onClick={() => choose(customer)} aria-label={t("sale.customer.chooseNamed", { name: customer.name || t("sale.unnamedCustomer") })}>
                            {t("sale.customer.choose")}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <FormField label={t("sale.customer.fullName")} required id="sale-customer-name" error={errors.customerName} className="md:col-span-2">
              <Input
                autoComplete="off"
                value={draft.newCustomer.name}
                onChange={(event) => onChange({ newCustomer: { ...draft.newCustomer, name: event.target.value } })}
              />
            </FormField>
            <FormField
              label={t("sale.fields.customerPhone")}
              required
              id="sale-customer-phone"
              hint={t("sale.customer.phoneHint")}
              error={errors.customerPhone}
            >
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="off"
                value={draft.newCustomer.phone}
                onChange={(event) => onChange({ newCustomer: { ...draft.newCustomer, phone: event.target.value } })}
              />
            </FormField>
            <FormField label={t("sale.fields.customerEmail")} id="sale-customer-email" error={errors.customerEmail}>
              <Input
                type="email"
                autoComplete="off"
                value={draft.newCustomer.email}
                onChange={(event) => onChange({ newCustomer: { ...draft.newCustomer, email: event.target.value } })}
              />
            </FormField>
          </div>
        )}
      </Section>
    </Card>
  );
}

// ── Step 3: handover ────────────────────────────────────────

function DeliveryStep({ draft, errors, onChange }: StepProps) {
  const t = useTranslations("vendorOrders");
  const describeFailure = useDescribeOrderFailure();
  const shipping = draft.delivery === "shipping";
  const agencies = useSaleAgencies(shipping);

  return (
    <Card>
      <Section title={t("detail.delivery")}>
        <RadioGroup
          label={t("sale.delivery.question")}
          value={draft.delivery}
          onValueChange={(value) => onChange({ delivery: value as SaleDraft["delivery"] })}
        >
          <Radio
            value="pickup"
            label={t("detail.deliveryFacts.method.pickup")}
            description={t("sale.delivery.pickupDescription")}
          />
          <Radio
            value="shipping"
            label={t("detail.deliveryFacts.method.shipping")}
            description={t("sale.delivery.shippingDescription")}
          />
        </RadioGroup>

        {shipping && (
          <div className="flex flex-col gap-3">
            {agencies.isError ? (
              <ErrorState
                title={t("sale.delivery.agenciesFailed")}
                description={describeFailure(agencies.error).message}
                onRetry={() => agencies.refetch()}
                retrying={agencies.isFetching}
              />
            ) : agencies.isPending ? (
              <Skeleton className="h-9" role="status" aria-label={t("sale.delivery.agenciesLoading")} />
            ) : agencies.data.length === 0 ? (
              <Alert tone="warning" title={t("sale.delivery.noAgency.title")}>
                {t("sale.delivery.noAgency.body")}
              </Alert>
            ) : (
              <AgencyField agencies={agencies.data} draft={draft} error={errors.agency} onChange={onChange} />
            )}

            <FormField
              label={t("sale.fields.addressLine")}
              required
              id="sale-address"
              error={errors.addressLine}
              hint={t("sale.delivery.addressHint")}
            >
              <Input
                autoComplete="off"
                value={draft.addressLine}
                onChange={(event) => onChange({ addressLine: event.target.value })}
              />
            </FormField>
            <FormField label={t("sale.delivery.city")}>
              <Input
                autoComplete="off"
                value={draft.addressCity}
                onChange={(event) => onChange({ addressCity: event.target.value })}
              />
            </FormField>
          </div>
        )}

        <FormField label={t("detail.deliveryFacts.note")} hint={t("sale.delivery.noteHint")}>
          <Textarea rows={2} maxLength={2000} value={draft.note} onChange={(event) => onChange({ note: event.target.value })} />
        </FormField>
      </Section>
    </Card>
  );
}

function AgencyField({
  agencies,
  draft,
  error,
  onChange,
}: {
  agencies: SaleAgency[];
  draft: SaleDraft;
  error: string | undefined;
  onChange: (patch: Partial<SaleDraft>) => void;
}) {
  const t = useTranslations("vendorOrders.sale");
  return (
    <FormField label={t("fields.agency")} required id="sale-agency" error={error}>
      <Select
        placeholder={t("delivery.chooseAgency")}
        value={draft.agencyId}
        onChange={(event) => onChange({ agencyId: event.target.value })}
        options={agencies.map((agency) => ({ value: agency.id, label: agency.name || t("unnamedAgency") }))}
      />
    </FormField>
  );
}

// ── Step 4: review ──────────────────────────────────────────

function ReviewStep({
  draft,
  totals,
  onEdit,
}: {
  draft: SaleDraft;
  totals: SaleTotals;
  onEdit: (step: SaleStep) => void;
}) {
  const t = useTranslations("vendorOrders");
  const agencies = useSaleAgencies(draft.delivery === "shipping");
  const agency = agencies.data?.find((candidate) => candidate.id === draft.agencyId);
  const agencyName = agency ? agency.name || t("sale.unnamedAgency") : null;
  const customer =
    draft.customerMode === "existing"
      ? { name: draft.customer ? draft.customer.name || t("sale.unnamedCustomer") : "—", contact: draft.customer?.phone ?? draft.customer?.email ?? null }
      : { name: draft.newCustomer.name.trim() || "—", contact: draft.newCustomer.phone.trim() || null };

  return (
    <>
      <Card>
        <Section
          title={t("detail.items")}
          actions={
            <Button size="compact" onClick={() => onEdit("items")}>
              {t("sale.review.edit")}
            </Button>
          }
        >
          <ul className="divide-y divide-border">
            {draft.lines.map((line) => (
              <li key={line.productId} className="flex items-baseline justify-between gap-3 py-2 first:pt-0">
                <span className="min-w-0 text-body text-foreground">
                  <span className="tabular-nums">{line.quantity} × </span>
                  {line.name}
                </span>
                <Money francs={line.unitPriceFrancs * line.quantity} className="text-body text-foreground" />
              </li>
            ))}
          </ul>
          <TotalsList totals={totals} />
        </Section>
      </Card>

      <Card>
        <Section
          title={t("detail.customer")}
          actions={
            <Button size="compact" onClick={() => onEdit("customer")}>
              {t("sale.review.edit")}
            </Button>
          }
        >
          <DescriptionList
            items={[
              { label: draft.customerMode === "new" ? t("sale.customer.new") : t("detail.customer"), value: customer.name },
              ...(customer.contact ? [{ label: t("sale.review.contact"), value: <span className="tabular-nums">{customer.contact}</span> }] : []),
            ]}
          />
        </Section>
      </Card>

      <Card>
        <Section
          title={t("detail.delivery")}
          actions={
            <Button size="compact" onClick={() => onEdit("delivery")}>
              {t("sale.review.edit")}
            </Button>
          }
        >
          {draft.delivery === "pickup" ? (
            <DescriptionList
              items={[
                { label: t("detail.deliveryFacts.mode"), value: t("detail.deliveryFacts.method.pickup") },
                { label: t("sale.review.after"), value: t("sale.review.afterPickup") },
                ...(draft.note.trim() ? [{ label: t("detail.deliveryFacts.note"), value: draft.note.trim() }] : []),
              ]}
            />
          ) : (
            <DescriptionList
              items={[
                { label: t("detail.deliveryFacts.mode"), value: t("detail.deliveryFacts.method.shipping") },
                { label: t("detail.deliveryFacts.agency"), value: agencyName ?? "—" },
                {
                  label: t("detail.deliveryFacts.address"),
                  value: [draft.addressLine.trim(), draft.addressCity.trim()].filter(Boolean).join(", ") || "—",
                },
                { label: t("sale.review.after"), value: t("sale.review.afterShipping") },
                ...(draft.note.trim() ? [{ label: t("detail.deliveryFacts.note"), value: draft.note.trim() }] : []),
              ]}
            />
          )}
        </Section>
      </Card>

      <Alert tone="info" title={t("sale.review.stock.title")}>
        {t("sale.review.stock.body")}
      </Alert>
    </>
  );
}
