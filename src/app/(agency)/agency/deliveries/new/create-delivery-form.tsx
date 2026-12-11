"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { MapPin, Package, Pencil, SlidersHorizontal, Store, User, UserPlus } from "@/components/icons";
import {
  Button,
  DescriptionList,
  FormErrorSummary,
  FormField,
  Input,
  PageHeader,
  Radio,
  RadioGroup,
  Select,
  StepActions,
  Stepper,
  Textarea,
  formatMoneyFromFrancs,
} from "@/design-system";
import { CourierPicker } from "@/features/agency/components/courier-picker";
import { AgencyPage } from "@/features/agency/components/page";
import { Panel } from "@/features/agency/components/panel";
import type { Courier } from "@/features/agency/couriers/contract";
import { deliveryLabel } from "@/features/agency/deliveries/contract";
import { useCreateDelivery, useShopSuggestions } from "@/features/agency/deliveries/hooks";
import {
  EMPTY_NEW_DELIVERY,
  NEW_DELIVERY_FIELDS,
  NEW_DELIVERY_SERVER_FIELD,
  NEW_DELIVERY_STEPS,
  newDeliveryFields,
  newDeliveryRequest,
  paymentMethodOptions,
  parseAmount,
  validateNewDelivery,
  type NewDeliveryField,
  type NewDeliveryForm,
  type NewDeliveryPriority,
} from "@/features/agency/deliveries/new-delivery";
import type { ShopSuggestion } from "@/features/agency/deliveries/shops";
import { describeAgencyFailure } from "@/features/agency/errors";
import { useOneAtATime } from "@/features/agency/single-flight";
import { formatLongDate } from "@/features/agency/format";

const LIST = "/agency/deliveries";

type Errors = Partial<Record<NewDeliveryField, string>>;

/**
 * Shops of the marketplace whose name holds what is typed as the sender.
 * Only ever a suggestion: the sender of a delivery the agency enters is
 * often no shop of the marketplace, and the field stays free text.
 */
function ShopSuggestions({ typed, onChoose }: { typed: string; onChoose: (shop: ShopSuggestion) => void }) {
  const t = useTranslations("agency.newDelivery");
  const shops = useShopSuggestions(typed);
  if (shops.length === 0) return null;
  return (
    <div className="-mt-2">
      <p id="delivery-shop-suggestions" className="text-meta text-foreground-muted">
        {t("shops.heading")}
      </p>
      <ul aria-labelledby="delivery-shop-suggestions" className="mt-1.5 flex flex-col gap-1.5">
        {shops.map((shop) => (
          <li key={shop.id}>
            <button
              type="button"
              onClick={() => onChoose(shop)}
              className="flex w-full min-w-0 items-start gap-2.5 rounded-control border border-border bg-surface p-2.5 text-left transition-colors duration-100 hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              <Store className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-body font-medium text-foreground">{shop.name}</span>
                <span className="truncate text-meta text-foreground-muted">{shop.address ?? t("shops.noAddress")}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What choosing a shop filled in for the pickup, said once it is chosen. */
function takenFrom(shop: ShopSuggestion): "takenAddressPhone" | "takenAddress" | "takenPhone" | "takenNothing" {
  if (shop.address && shop.phone) return "takenAddressPhone";
  if (shop.address) return "takenAddress";
  if (shop.phone) return "takenPhone";
  return "takenNothing";
}

export function CreateDeliveryForm() {
  const t = useTranslations("agency.newDelivery");
  const locale = useLocale();
  const fields = newDeliveryFields(locale);
  const methods = paymentMethodOptions(locale);
  const steps = NEW_DELIVERY_STEPS.map((entry) => ({ id: entry.id, label: t(`steps.${entry.id}`) }));
  const router = useRouter();
  const create = useCreateDelivery();
  const [form, setForm] = useState<NewDeliveryForm>(EMPTY_NEW_DELIVERY);
  const [stepIndex, setStepIndex] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  // Kept for the recap: the picker only reports the user id.
  const [courier, setCourier] = useState<Courier | null>(null);
  // The shop of the marketplace the sender was taken from, while the name is still its name.
  const [shop, setShop] = useState<ShopSuggestion | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const step = NEW_DELIVERY_STEPS[stepIndex];
  const errorSteps = [...new Set(Object.keys(errors).map((field) => NEW_DELIVERY_FIELDS[field as NewDeliveryField].step))];

  const set = <Field extends NewDeliveryField>(field: Field, value: NewDeliveryForm[Field]) => {
    setForm((current) => ({ ...current, [field]: value }));
    // An error leaves with the first change of its field.
    setErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const field = (name: NewDeliveryField) => ({ id: NEW_DELIVERY_FIELDS[name].id, label: fields[name].label, error: errors[name] ?? null });

  /** Takes the name of a shop, and what its record says of where the parcel is collected. */
  function chooseShop(chosen: ShopSuggestion) {
    setShop(chosen);
    set("vendorName", chosen.name);
    if (chosen.address) set("pickupAddress", chosen.address);
    if (chosen.phone) set("pickupPhone", chosen.phone);
  }
  /** The sender typed by hand. What a shop had filled in leaves with its name, unless it was corrected since. */
  function changeSender(value: string) {
    if (shop && value.trim() !== shop.name) {
      setForm((current) => ({
        ...current,
        pickupAddress: current.pickupAddress === shop.address ? "" : current.pickupAddress,
        pickupPhone: current.pickupPhone === shop.phone ? "" : current.pickupPhone,
      }));
      setShop(null);
    }
    set("vendorName", value);
  }
  const shopNote = shop ? t(`shops.${takenFrom(shop)}`) : null;

  /** Shows what is wrong, on the step that holds the first of it. */
  function showErrors(found: Errors) {
    setErrors(found);
    const first = NEW_DELIVERY_STEPS.findIndex((candidate) => Object.keys(found).some((name) => NEW_DELIVERY_FIELDS[name as NewDeliveryField].step === candidate.id));
    if (first >= 0) setStepIndex(first);
    top.current?.scrollIntoView({ block: "start" });
  }

  function goTo(index: number) {
    setStepIndex(index);
    top.current?.scrollIntoView({ block: "start" });
  }

  function next() {
    const found = validateNewDelivery(form, step.id, locale);
    if (Object.keys(found).length > 0) showErrors(found);
    else {
      setErrors({});
      goTo(stepIndex + 1);
    }
  }

  // One at a time: two clicks on « Créer la course » used to create two deliveries.
  const submit = useOneAtATime(async () => {
    const found = validateNewDelivery(form, undefined, locale);
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    try {
      const created = await create.mutateAsync(newDeliveryRequest(form));
      toast.success(t("created", { reference: deliveryLabel(created.reference, locale) }));
      router.push(`${LIST}/${created.id}`);
    } catch (error) {
      const failure = describeAgencyFailure(error, locale);
      const fromServer: Errors = {};
      for (const [name, message] of Object.entries(failure.fields)) {
        const local = NEW_DELIVERY_SERVER_FIELD[name];
        if (local) fromServer[local] = message;
      }
      if (Object.keys(fromServer).length > 0) showErrors(fromServer);
      toast.error(failure.message);
    }
  });

  const items = parseAmount(form.itemsCount);
  const total = parseAmount(form.orderTotal);
  const fee = parseAmount(form.shippingAmount);
  const slot = [form.timeFrom, form.timeTo].filter(Boolean).join(" – ");

  return (
    <AgencyPage className="max-w-3xl">
      <div ref={top} className="scroll-mt-4" />
      <PageHeader
        title={t("title")}
        description={t("description")}
        back={{ label: t("back"), href: LIST }}
      />

      <Stepper steps={steps} currentStep={stepIndex} errorSteps={errorSteps} label={t("stepsLabel")} />

      <FormErrorSummary errors={errors as Record<string, string>} fields={fields} />

      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (stepIndex === NEW_DELIVERY_STEPS.length - 1) void submit();
          else next();
        }}
      >
        {step.id === "parcel" && (
          <Panel title={t("parcel.title")} icon={Package} description={t("parcel.description")}>
            <div className="flex flex-col gap-4">
              <FormField {...field("vendorName")} required hint={t("parcel.vendorHint")}>
                <Input value={form.vendorName} onChange={(event) => changeSender(event.target.value)} maxLength={255} autoComplete="off" />
              </FormField>
              {shopNote ? (
                <p role="status" className="-mt-2 text-meta text-foreground-muted">
                  {shopNote}
                </p>
              ) : (
                <ShopSuggestions typed={form.vendorName} onChoose={chooseShop} />
              )}
              <div className="grid gap-4 md:grid-cols-2">
                <FormField {...field("itemsCount")} required>
                  <Input inputMode="numeric" value={form.itemsCount} onChange={(event) => set("itemsCount", event.target.value)} />
                </FormField>
                <FormField {...field("orderTotal")} required hint={t("parcel.orderTotalHint")}>
                  <Input inputMode="decimal" suffix="FCFA" value={form.orderTotal} onChange={(event) => set("orderTotal", event.target.value)} />
                </FormField>
              </div>
              <RadioGroup label={fields.paymentStatus.label} value={form.paymentStatus} onValueChange={(value) => set("paymentStatus", value as NewDeliveryForm["paymentStatus"])} required>
                <Radio value="pending" label={t("parcel.collectOnDelivery")} description={t("parcel.collectOnDeliveryHint")} />
                <Radio value="paid" label={t("parcel.alreadyPaid")} description={t("parcel.alreadyPaidHint")} />
              </RadioGroup>
              <FormField {...field("paymentMethod")}>
                <Select value={form.paymentMethod} onChange={(event) => set("paymentMethod", event.target.value)} options={methods} />
              </FormField>
              <FormField {...field("orderNotes")} hint={t("parcel.notesHint")}>
                <Textarea rows={3} maxLength={2000} value={form.orderNotes} onChange={(event) => set("orderNotes", event.target.value)} />
              </FormField>
            </div>
          </Panel>
        )}

        {step.id === "addresses" && (
          <>
            <Panel title={t("pickup.title")} icon={Store} tone="info" description={t("pickup.description")}>
              <div className="flex flex-col gap-4">
                <FormField {...field("pickupAddress")} required>
                  <Input value={form.pickupAddress} onChange={(event) => set("pickupAddress", event.target.value)} maxLength={500} autoComplete="off" />
                </FormField>
                <FormField {...field("pickupPhone")} hint={t("pickup.phoneHint")}>
                  <Input type="tel" inputMode="tel" value={form.pickupPhone} onChange={(event) => set("pickupPhone", event.target.value)} maxLength={32} autoComplete="off" />
                </FormField>
              </div>
            </Panel>
            <Panel title={t("dropoff.title")} icon={MapPin} description={t("dropoff.description")}>
              <div className="flex flex-col gap-4">
                <FormField {...field("deliveryAddress")} required>
                  <Input value={form.deliveryAddress} onChange={(event) => set("deliveryAddress", event.target.value)} maxLength={500} autoComplete="off" />
                </FormField>
                <FormField {...field("deliveryInstructions")} hint={t("dropoff.instructionsHint")}>
                  <Textarea rows={2} maxLength={2000} value={form.deliveryInstructions} onChange={(event) => set("deliveryInstructions", event.target.value)} />
                </FormField>
              </div>
            </Panel>
            <Panel title={t("recipient.title")} icon={User} tone="info" description={t("recipient.description")}>
              <div className="flex flex-col gap-4">
                <FormField {...field("clientName")} required>
                  <Input value={form.clientName} onChange={(event) => set("clientName", event.target.value)} maxLength={255} autoComplete="off" />
                </FormField>
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField {...field("clientPhone")} required>
                    <Input type="tel" inputMode="tel" value={form.clientPhone} onChange={(event) => set("clientPhone", event.target.value)} maxLength={32} autoComplete="off" />
                  </FormField>
                  <FormField {...field("clientEmail")} hint={t("optional")}>
                    <Input type="email" inputMode="email" value={form.clientEmail} onChange={(event) => set("clientEmail", event.target.value)} maxLength={255} autoComplete="off" />
                  </FormField>
                </div>
              </div>
            </Panel>
          </>
        )}

        {step.id === "courier" && (
          <>
            <Panel title={t("courier.title")} icon={UserPlus} description={t("courier.description")}>
              <div id={NEW_DELIVERY_FIELDS.courierUserId.id}>
                <CourierPicker
                  value={form.courierUserId}
                  onChange={(userId, chosen) => {
                    set("courierUserId", userId);
                    setCourier(chosen);
                  }}
                  none={{ label: t("courier.later"), description: t("courier.laterHint") }}
                  disabled={create.isPending}
                />
                {errors.courierUserId && (
                  <p role="alert" className="mt-2 text-meta text-danger-fg">
                    {errors.courierUserId}
                  </p>
                )}
              </div>
            </Panel>
            <Panel title={t("options.title")} icon={SlidersHorizontal} tone="neutral">
              <div className="flex flex-col gap-4">
                <RadioGroup label={fields.priority.label} value={form.priority} onValueChange={(value) => set("priority", value as NewDeliveryPriority)}>
                  <Radio value="urgent" label={t("options.urgent")} description={t("options.urgentHint")} />
                  <Radio value="normal" label={t("options.normal")} />
                  <Radio value="low" label={t("options.low")} description={t("options.lowHint")} />
                </RadioGroup>
                <FormField {...field("shippingAmount")} hint={t("options.shippingHint")}>
                  <Input inputMode="decimal" suffix="FCFA" value={form.shippingAmount} onChange={(event) => set("shippingAmount", event.target.value)} />
                </FormField>
                <div className="grid gap-4 md:grid-cols-3">
                  <FormField {...field("deliveryDate")} hint={t("options.dateHint")}>
                    <Input type="date" value={form.deliveryDate} onChange={(event) => set("deliveryDate", event.target.value)} />
                  </FormField>
                  <FormField {...field("timeFrom")}>
                    <Input type="time" value={form.timeFrom} onChange={(event) => set("timeFrom", event.target.value)} />
                  </FormField>
                  <FormField {...field("timeTo")} hint={t("options.timeToHint")}>
                    <Input type="time" value={form.timeTo} onChange={(event) => set("timeTo", event.target.value)} />
                  </FormField>
                </div>
              </div>
            </Panel>
          </>
        )}

        {step.id === "summary" && (
          <>
            <Panel
              title={t("parcel.title")}
              icon={Package}
              actions={
                <Button size="compact" icon={Pencil} onClick={() => goTo(0)}>
                  {t("edit")}
                </Button>
              }
            >
              <DescriptionList
                className="-my-2"
                items={[
                  { label: t("summary.sender"), value: form.vendorName },
                  { label: t("summary.items"), value: items === null ? "—" : t("summary.itemsCount", { count: items }) },
                  { label: t("summary.value"), value: total === null ? "—" : formatMoneyFromFrancs(total) },
                  { label: t("summary.payment"), value: `${form.paymentStatus === "paid" ? t("parcel.alreadyPaid") : t("parcel.collectOnDelivery")} · ${methods.find((option) => option.value === form.paymentMethod)?.label ?? form.paymentMethod}` },
                  ...(form.orderNotes.trim() ? [{ label: t("summary.notes"), value: form.orderNotes.trim() }] : []),
                ]}
              />
            </Panel>
            <Panel
              title={t("summary.addressesTitle")}
              icon={MapPin}
              actions={
                <Button size="compact" icon={Pencil} onClick={() => goTo(1)}>
                  {t("edit")}
                </Button>
              }
            >
              <DescriptionList
                className="-my-2"
                items={[
                  { label: t("pickup.title"), value: [form.pickupAddress.trim(), form.pickupPhone.trim()].filter(Boolean).join(" · ") },
                  { label: t("dropoff.title"), value: form.deliveryAddress.trim() },
                  ...(form.deliveryInstructions.trim() ? [{ label: fields.deliveryInstructions.label, value: form.deliveryInstructions.trim() }] : []),
                  { label: t("recipient.title"), value: [form.clientName.trim(), form.clientPhone.trim(), form.clientEmail.trim()].filter(Boolean).join(" · ") },
                ]}
              />
            </Panel>
            <Panel
              title={t("steps.courier")}
              icon={UserPlus}
              actions={
                <Button size="compact" icon={Pencil} onClick={() => goTo(2)}>
                  {t("edit")}
                </Button>
              }
            >
              <DescriptionList
                className="-my-2"
                items={[
                  { label: t("courier.title"), value: courier && form.courierUserId ? courier.name : t("summary.courierLater") },
                  { label: fields.priority.label, value: t(`options.${form.priority}`) },
                  { label: fields.shippingAmount.label, value: fee === null ? t("summary.feeNotSet") : formatMoneyFromFrancs(fee) },
                  { label: t("summary.promised"), value: form.deliveryDate ? [formatLongDate(form.deliveryDate, locale), slot].filter(Boolean).join(", ") : t("summary.noDate") },
                ]}
              />
            </Panel>
          </>
        )}

        <StepActions
          isFirstStep={stepIndex === 0}
          isLastStep={stepIndex === NEW_DELIVERY_STEPS.length - 1}
          onPrevious={() => goTo(stepIndex - 1)}
          onNext={next}
          onSubmit={submit}
          submitLabel={t("submit")}
          submitting={create.isPending}
          sticky
        />
      </form>
    </AgencyPage>
  );
}
