"use client";

import { useState } from "react";
import { TicketPercent } from "@/components/icons";
import { toast } from "sonner";
import { Alert, Button, Dialog, DialogContent, FormField, Input, Select } from "@/design-system";
import { DISCOUNT_TYPES, checkCoupon, today, wholeNumber, type CouponDraft, type CouponErrors, type DiscountType } from "../contract";
import { useMarketingCommand } from "../hooks";
import { describeChangeFailure, formatFrancs, useMarketingWords } from "./bits";

/** Fields of the server, named as the form names them. */
const FIELD_OF: Record<string, keyof CouponDraft> = {
  code: "code",
  discount_type: "type",
  discount_value: "value",
  min_subtotal: "minSubtotal",
  total_usage_limit: "usageLimit",
  per_customer_limit: "perCustomerLimit",
  starts_at: "startsAt",
  ends_at: "endsAt",
};

function emptyDraft(): CouponDraft {
  const start = today();
  const end = new Date();
  end.setMonth(end.getMonth() + 1);
  return { code: "", type: "percent_off", value: "", minSubtotal: "", usageLimit: "", perCustomerLimit: "1", startsAt: start, endsAt: today(end) };
}

export function CouponDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <CouponForm onClose={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function CouponForm({ onClose }: { onClose: () => void }) {
  const { t, typeLabel, problems } = useMarketingWords();
  const [draft, setDraft] = useState<CouponDraft>(emptyDraft);
  const [errors, setErrors] = useState<CouponErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const command = useMarketingCommand();

  const set = <Field extends keyof CouponDraft>(field: Field, value: CouponDraft[Field]) => {
    setDraft((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const submit = (event?: React.FormEvent) => {
    event?.preventDefault();
    const found = problems(checkCoupon(draft));
    setErrors(found);
    setRefusal(null);
    if (Object.keys(found).length > 0) return;

    command.mutate(
      { type: "create-coupon", draft },
      {
        onSuccess: () => {
          toast.success(t("coupon.created", { code: draft.code.trim().toUpperCase() }));
          onClose();
        },
        onError: (failure) => {
          const described = describeChangeFailure(failure, t);
          const fields: CouponErrors = {};
          for (const [key, message] of Object.entries(described.fields)) {
            if (FIELD_OF[key]) fields[FIELD_OF[key]] = message;
          }
          setErrors(fields);
          if (Object.keys(fields).length === 0) setRefusal(described.message);
        },
      },
    );
  };

  const value = wholeNumber(draft.value);
  const minimum = wholeNumber(draft.minSubtotal);
  // What the offer does, in a sentence, before it is published.
  const reduction = value && value > 0 ? (draft.type === "percent_off" ? t("coupon.percentReduction", { value }) : t("coupon.amountReduction", { amount: formatFrancs(value) })) : null;
  const summary = reduction
    ? minimum
      ? t("coupon.summaryWithMinimum", { reduction, minimum: formatFrancs(minimum) })
      : t("coupon.summary", { reduction })
    : t("coupon.summaryEmpty");

  return (
    <DialogContent
      title={t("coupon.title")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={command.isPending}>
            {t("form.cancel")}
          </Button>
          <Button variant="primary" icon={TicketPercent} loading={command.isPending} onClick={() => submit()}>
            {t("coupon.submit")}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {refusal && <Alert tone="danger" title={refusal} />}

        <FormField label={t("coupon.code")} required error={errors.code} hint={t("coupon.codeHint")}>
          <Input value={draft.code} onChange={(event) => set("code", event.target.value.toUpperCase())} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={50} placeholder={t("coupon.codePlaceholder")} autoFocus />
        </FormField>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField label={t("form.type")} required error={errors.type}>
            <Select value={draft.type} onChange={(event) => set("type", event.target.value as DiscountType)} options={DISCOUNT_TYPES.map((type) => ({ value: type, label: typeLabel(type) }))} />
          </FormField>
          <FormField label={t("form.value")} required error={errors.value} hint={draft.type === "percent_off" ? t("coupon.valueHintPercent") : t("coupon.valueHintAmount")}>
            <Input inputMode="numeric" value={draft.value} onChange={(event) => set("value", event.target.value)} suffix={draft.type === "percent_off" ? "%" : t("form.amountSuffix")} autoComplete="off" />
          </FormField>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField label={t("coupon.minimum")} error={errors.minSubtotal} hint={t("coupon.minimumHint")}>
            <Input inputMode="numeric" value={draft.minSubtotal} onChange={(event) => set("minSubtotal", event.target.value)} suffix={t("form.amountSuffix")} autoComplete="off" />
          </FormField>
          <FormField label={t("coupon.usageLimit")} error={errors.usageLimit} hint={t("coupon.usageLimitHint")}>
            <Input inputMode="numeric" value={draft.usageLimit} onChange={(event) => set("usageLimit", event.target.value)} autoComplete="off" />
          </FormField>
        </div>

        <FormField label={t("coupon.perCustomer")} error={errors.perCustomerLimit} hint={t("coupon.perCustomerHint")}>
          <Input inputMode="numeric" value={draft.perCustomerLimit} onChange={(event) => set("perCustomerLimit", event.target.value)} autoComplete="off" />
        </FormField>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField label={t("form.startsAt")} required error={errors.startsAt}>
            <Input type="date" value={draft.startsAt} onChange={(event) => set("startsAt", event.target.value)} />
          </FormField>
          <FormField label={t("form.endsAt")} required error={errors.endsAt} hint={t("coupon.endsAtHint")}>
            <Input type="date" value={draft.endsAt} min={draft.startsAt || undefined} onChange={(event) => set("endsAt", event.target.value)} />
          </FormField>
        </div>

        <p className="rounded-control bg-surface-subtle p-3 text-label text-foreground-muted">{summary}</p>

        {/* Enter in a field sends the form. */}
        <button type="submit" hidden />
      </form>
    </DialogContent>
  );
}
