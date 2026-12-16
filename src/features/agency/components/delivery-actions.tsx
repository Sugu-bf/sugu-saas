"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import { Ban, Check, CircleAlert, PackageCheck, Truck, Undo2, type AppIcon } from "@/components/icons";
import { Button, ConfirmDialog, Dialog, DialogClose, DialogContent, FormField, Input, Textarea } from "@/design-system";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { deliveryLabel, type DeliveryRow } from "../deliveries/contract";
import { useCheckDeliveryAction, useDeliveryAction } from "../deliveries/hooks";
import { isOutcomeUnknown } from "@/lib/http/failure";
import { describeAgencyFailure } from "../errors";
import { agencyText } from "../i18n";
import { useOneAtATime } from "../single-flight";
import { AssignCourierDialog } from "./assign-courier-dialog";

// ============================================================
// What the agency does to ONE delivery, wherever it is shown:
// the list, its page, the dashboard. The server says what is
// allowed (`nextStatuses`, `canAssign`, `canReassign`,
// `awaitingDecision`); this file words it and asks before acting.
// ============================================================

export type DeliveryTarget = Pick<DeliveryRow, "id" | "reference" | "status" | "courier" | "feeFrancs" | "nextStatuses" | "canAssign" | "canReassign" | "awaitingDecision" | "manual">;

export type DeliveryIntent =
  | { kind: "accept"; delivery: DeliveryTarget }
  | { kind: "refuse"; delivery: DeliveryTarget }
  | { kind: "assign"; delivery: DeliveryTarget }
  | { kind: "status"; delivery: DeliveryTarget; status: string }
  | { kind: "price"; delivery: DeliveryTarget };

interface StatusAction {
  label: string;
  icon: AppIcon;
  /** What will happen, said before it does. */
  consequence: string;
  /** The toast once done, for one delivery. */
  doneOne: (name: string) => string;
  /** The toast once done, for a selection. */
  doneMany: (count: number) => string;
  tone?: "danger";
  /** Asks why: the reason is kept in the notes of the delivery. */
  withReason?: boolean;
  /** Asks the code the customer received: « delivered » is confirmed on it. */
  withCode?: boolean;
}

type StatusKey = "inTransit" | "delivered" | "deliveryFailed" | "pending";

/** The status changes an agency makes by hand. `assigned` is not one: it comes with the choice of a courier. */
const STATUS_ACTIONS: Record<string, { key: StatusKey; icon: AppIcon; tone?: "danger"; withReason?: boolean; withCode?: boolean }> = {
  in_transit: { key: "inTransit", icon: Truck },
  delivered: { key: "delivered", icon: PackageCheck, withCode: true },
  delivery_failed: { key: "deliveryFailed", icon: CircleAlert, tone: "danger", withReason: true },
  pending: { key: "pending", icon: Undo2 },
};

/**
 * `manual`: a delivery the agency entered itself. It has no customer of Feredia to give a code: the agency confirms
 * the hand-over on its own word, as its seller (server, D30).
 */
export function statusActionOf(status: string, locale: string = DEFAULT_LOCALE, manual = false): StatusAction | null {
  const entry = STATUS_ACTIONS[status];
  if (!entry) return null;
  const t = agencyText(locale);
  return {
    label: t(`deliveryActions.status.${entry.key}.label`),
    icon: entry.icon,
    consequence: t(`deliveryActions.status.${entry.key}.consequence`),
    doneOne: (name) => t(`deliveryActions.status.${entry.key}.doneOne`, { name }),
    doneMany: (count) => t(`deliveryActions.status.${entry.key}.doneMany`, { count }),
    tone: entry.tone,
    withReason: entry.withReason,
    withCode: entry.withCode && !manual,
  };
}

/** The status changes to offer for a delivery, in the order the server allows them. */
export function statusActionsFor(delivery: Pick<DeliveryRow, "nextStatuses">, locale: string = DEFAULT_LOCALE): { status: string; action: StatusAction }[] {
  return delivery.nextStatuses.flatMap((status) => {
    const action = statusActionOf(status, locale);
    return action ? [{ status, action }] : [];
  });
}

/** How the choice of a courier is called for this delivery: a first choice, a change, or a new attempt. */
export function assignLabelOf(delivery: Pick<DeliveryRow, "status" | "courier">, locale: string = DEFAULT_LOCALE): string {
  const t = agencyText(locale);
  if (delivery.status === "delivery_failed") return t("deliveryActions.assign.retry");
  return delivery.courier ? t("deliveryActions.assign.reassign") : t("deliveryActions.assign.assign");
}

const REASON_FORM = "delivery-reason-form";
const CODE_FORM = "delivery-code-form";
const PRICE_FORM = "delivery-price-form";

/**
 * A reason, typed. Lives inside the dialog: a dialog reopened mounts a new
 * one, so the field always starts empty.
 */
function ReasonForm({ label, placeholder, hint, required, onSubmit }: { label: string; placeholder: string; hint?: string; required: boolean; onSubmit: (reason: string) => void }) {
  const t = useTranslations("agency.deliveryActions");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      id={REASON_FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const text = reason.trim();
        if (required && text === "") setError(t("refuse.reasonRequired"));
        else onSubmit(text);
      }}
    >
      <FormField label={label} required={required} hint={hint} error={error}>
        <Textarea
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setError(null);
          }}
          placeholder={placeholder}
        />
      </FormField>
    </form>
  );
}

function PriceForm({ francs, onSubmit }: { francs: number; onSubmit: (francs: number) => void }) {
  const t = useTranslations("agency.deliveryActions");
  const [amount, setAmount] = useState(String(francs));
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      id={PRICE_FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const value = Number(amount.replace(/\s/g, "").replace(",", "."));
        if (!Number.isFinite(value) || value <= 0) setError(t("price.invalid"));
        else onSubmit(value);
      }}
    >
      <FormField label={t("price.label")} required error={error}>
        <Input
          inputMode="numeric"
          suffix="FCFA"
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value);
            setError(null);
          }}
        />
      </FormField>
    </form>
  );
}

/** The delivery code as the server compares it: eight letters and digits in capitals (ABCD1234), without the spaces typed between them. */
export function deliveryCodeOf(typed: string): string {
  return typed.replace(/\s+/g, "").toUpperCase();
}

/** The code the customer received, as the customer reads it out. Required: the server confirms the delivery on it. */
function CodeForm({ onSubmit }: { onSubmit: (code: string) => void }) {
  const t = useTranslations("agency.deliveryActions.deliveredCode");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      id={CODE_FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const text = deliveryCodeOf(code);
        if (text === "") setError(t("required"));
        else onSubmit(text);
      }}
    >
      <FormField label={t("label")} required hint={t("hint")} error={error}>
        <Input
          value={code}
          onChange={(event) => {
            setCode(event.target.value.toUpperCase());
            setError(null);
          }}
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={10}
          className="font-mono tracking-widest"
        />
      </FormField>
    </form>
  );
}

export interface DeliveryActionDialogsProps {
  /** What the user asked for; null when nothing is open. */
  intent: DeliveryIntent | null;
  onClose: () => void;
  /** Called once the server has accepted the action, e.g. to leave a page whose delivery was refused. */
  onDone?: (intent: DeliveryIntent) => void;
}

export function DeliveryActionDialogs({ intent, onClose, onDone }: DeliveryActionDialogsProps) {
  const t = useTranslations("agency.deliveryActions");
  const locale = useLocale();
  const action = useDeliveryAction();
  const check = useCheckDeliveryAction();

  const delivery = intent?.delivery ?? null;
  const name = deliveryLabel(delivery?.reference ?? null, locale);
  const statusAction = intent?.kind === "status" ? statusActionOf(intent.status, locale, intent.delivery.manual) : null;
  const statusDone = statusAction ? statusAction.doneOne(name) : t("updatedOne", { name });
  const refusing = intent?.kind === "refuse";
  const reasoned = refusing || (intent?.kind === "status" && Boolean(statusAction?.withReason));

  /** Runs an action, reports it, and rethrows on failure so the dialog stays open. One at a time: a second click joins the first. */
  const run = useOneAtATime(async (request: Parameters<typeof action.mutateAsync>[0], done: string) => {
    if (!intent) return;
    try {
      await action.mutateAsync(request);
    } catch (error) {
      // No answer is not a refusal: the delivery is read again, and a change
      // that shows on it is a success, the dialog closes (UAT-010).
      if (!(isOutcomeUnknown(error) && (await check(request)))) {
        toast.error(describeAgencyFailure(error, locale).message);
        throw error;
      }
    }
    toast.success(done);
    onDone?.(intent);
  });

  /** The same, for a form inside a dialog: closes it on success, leaves it open on a refusal. */
  function submit(request: Parameters<typeof action.mutateAsync>[0], done: string) {
    run(request, done).then(onClose, () => undefined);
  }

  return (
    <>
      <ConfirmDialog
        open={intent?.kind === "accept"}
        onOpenChange={(open) => !open && onClose()}
        title={t("accept.title", { name })}
        description={t("accept.description")}
        confirmLabel={t("accept.confirm")}
        confirmIcon={Check}
        onConfirm={() => (delivery ? run({ type: "accept", id: delivery.id }, t("accept.done", { name })) : undefined)}
      />

      <ConfirmDialog
        open={intent?.kind === "status" && statusAction !== null && !statusAction.withReason && !statusAction.withCode}
        onOpenChange={(open) => !open && onClose()}
        title={t("statusConfirmTitle", { action: statusAction?.label ?? t("changeStatus"), name })}
        description={statusAction?.consequence ?? ""}
        confirmLabel={statusAction?.label ?? t("confirm")}
        confirmIcon={statusAction?.icon}
        tone={statusAction?.tone === "danger" ? "danger" : "default"}
        onConfirm={() =>
          delivery && intent?.kind === "status"
            ? run({ type: "status", id: delivery.id, status: intent.status }, statusDone)
            : undefined
        }
      />

      <Dialog open={reasoned} onOpenChange={(open) => !open && !action.isPending && onClose()}>
        <DialogContent
          size="sm"
          title={refusing ? t("refuse.title", { name }) : t("statusReasonTitle", { action: statusAction?.label ?? "", name })}
          description={refusing ? t("refuse.description") : statusAction?.consequence}
          footer={
            <>
              <DialogClose asChild>
                <Button disabled={action.isPending}>{t("cancel")}</Button>
              </DialogClose>
              <Button type="submit" form={REASON_FORM} variant="destructive" icon={refusing ? Ban : statusAction?.icon} loading={action.isPending}>
                {refusing ? t("refuse.confirm") : statusAction?.label}
              </Button>
            </>
          }
        >
          <ReasonForm
            label={refusing ? t("refuse.reasonLabel") : t("failure.reasonLabel")}
            required={refusing}
            hint={refusing ? undefined : t("failure.reasonHint")}
            placeholder={refusing ? t("refuse.reasonPlaceholder") : t("failure.reasonPlaceholder")}
            onSubmit={(reason) => {
              if (!delivery || !intent) return;
              if (intent.kind === "refuse") submit({ type: "refuse", id: delivery.id, reason }, t("refuse.done", { name }));
              else if (intent.kind === "status") {
                submit({ type: "status", id: delivery.id, status: intent.status, memo: reason || undefined }, statusDone);
              }
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={intent?.kind === "status" && Boolean(statusAction?.withCode)}
        onOpenChange={(open) => !open && !action.isPending && onClose()}
      >
        <DialogContent
          size="sm"
          title={t("statusConfirmTitle", { action: statusAction?.label ?? t("changeStatus"), name })}
          description={statusAction?.consequence}
          footer={
            <>
              <DialogClose asChild>
                <Button disabled={action.isPending}>{t("cancel")}</Button>
              </DialogClose>
              <Button type="submit" form={CODE_FORM} variant="primary" icon={statusAction?.icon} loading={action.isPending}>
                {statusAction?.label}
              </Button>
            </>
          }
        >
          <CodeForm
            onSubmit={(code) =>
              delivery && intent?.kind === "status" ? submit({ type: "status", id: delivery.id, status: intent.status, code }, statusDone) : undefined
            }
          />
        </DialogContent>
      </Dialog>

      <Dialog open={intent?.kind === "price"} onOpenChange={(open) => !open && !action.isPending && onClose()}>
        <DialogContent
          size="sm"
          title={t("price.title", { name })}
          description={t("price.description")}
          footer={
            <>
              <DialogClose asChild>
                <Button disabled={action.isPending}>{t("cancel")}</Button>
              </DialogClose>
              <Button type="submit" form={PRICE_FORM} variant="primary" icon={Check} loading={action.isPending}>
                {t("price.save")}
              </Button>
            </>
          }
        >
          <PriceForm
            francs={delivery?.feeFrancs ?? 0}
            onSubmit={(francs) => delivery && submit({ type: "price", id: delivery.id, francs }, t("price.done", { name }))}
          />
        </DialogContent>
      </Dialog>

      <AssignCourierDialog
        open={intent?.kind === "assign"}
        onOpenChange={(open) => !open && onClose()}
        title={t("assign.title", { action: delivery ? assignLabelOf(delivery, locale) : t("assign.assign"), name })}
        description={delivery?.courier ? t("assign.currently", { courier: delivery.courier.name }) : t("assign.description")}
        currentCourierUserId={delivery?.status === "delivery_failed" ? null : (delivery?.courier?.userId ?? null)}
        confirmLabel={delivery ? assignLabelOf(delivery, locale) : t("assign.assign")}
        onAssign={(courier) =>
          delivery ? run({ type: "assign", id: delivery.id, courierUserId: courier.userId }, t("assign.done", { name, courier: courier.name })) : undefined
        }
      />
    </>
  );
}
