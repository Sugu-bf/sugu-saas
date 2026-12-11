"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Ban, CirclePause, CirclePlay, ShieldCheck, ShieldX, UserCheck } from "@/components/icons";
import { Button, ConfirmDialog, Dialog, DialogClose, DialogContent, FormField, Textarea } from "@/design-system";
import type { Courier } from "../couriers/contract";
import { useCourierAction, type CourierAction } from "../couriers/hooks";
import { describeAgencyFailure } from "../errors";
import { useOneAtATime } from "../single-flight";
import { AssignDeliveryDialog } from "./assign-delivery-dialog";

// ============================================================
// What the agency does to the ACCOUNT of a courier, from the
// list or from his page: pause it, suspend it, bring it back,
// approve his documents, hand him a delivery. Each one says
// what it changes before it does.
//
// There is no "remove a courier": the backend has no such
// route. An account that must stop is suspended.
// ============================================================

export type CourierTarget = Pick<Courier, "id" | "userId" | "name" | "activity" | "status" | "isActive" | "kycVerified">;

export type CourierIntent =
  | { kind: "pause"; courier: CourierTarget }
  | { kind: "resume"; courier: CourierTarget }
  | { kind: "suspend"; courier: CourierTarget }
  | { kind: "activate"; courier: CourierTarget }
  | { kind: "verify"; courier: CourierTarget }
  | { kind: "reject"; courier: CourierTarget }
  | { kind: "assign"; courier: CourierTarget };

/** What can be done to this account, given what the server says of it. */
export function courierAbilities(courier: CourierTarget) {
  const suspended = courier.activity === "suspended" || courier.status === "suspended";
  const toVerify = courier.activity === "to_verify";
  const working = courier.activity === "available" || courier.activity === "on_delivery";
  return {
    /** A delivery can be handed to him. */
    assign: working,
    pause: working,
    resume: courier.activity === "paused",
    suspend: !suspended,
    activate: suspended,
    verify: toVerify && !suspended,
  };
}

const SUSPEND_FORM = "courier-suspend-form";

/** Why the account is suspended. Lives inside the dialog: a dialog reopened mounts a new one, empty. */
function SuspendForm({ onSubmit }: { onSubmit: (reason: string) => void }) {
  const t = useTranslations("agency.courierActions");
  const [reason, setReason] = useState("");
  return (
    <form
      id={SUSPEND_FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(reason);
      }}
    >
      <FormField label={t("reason")} hint={t("suspendReasonHint")}>
        <Textarea rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t("suspendReasonPlaceholder")} />
      </FormField>
    </form>
  );
}

const REJECT_FORM = "courier-reject-form";

/**
 * Why the documents are refused. Read by the courier, in their own space:
 * without it they are told they were refused, and not what to send again.
 */
function RejectForm({ onSubmit }: { onSubmit: (reason: string) => void }) {
  const t = useTranslations("agency.courierActions");
  const [reason, setReason] = useState("");
  return (
    <form
      id={REJECT_FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(reason);
      }}
    >
      <FormField label={t("reason")} hint={t("rejectReasonHint")}>
        <Textarea rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t("rejectReasonPlaceholder")} />
      </FormField>
    </form>
  );
}

export function CourierActionDialogs({ intent, onClose }: { intent: CourierIntent | null; onClose: () => void }) {
  const action = useCourierAction();
  const t = useTranslations("agency.courierActions");
  const locale = useLocale();

  const courier = intent?.courier ?? null;
  const name = courier?.name ?? "";

  /** Runs an action, reports it, and rethrows on failure so the dialog stays open. One at a time: a second click joins the first. */
  const run = useOneAtATime(async (request: CourierAction, done: string) => {
    try {
      await action.mutateAsync(request);
      toast.success(done);
    } catch (error) {
      toast.error(describeAgencyFailure(error, locale).message);
      throw error;
    }
  });

  function reject(reason: string) {
    if (!courier) return;
    run({ type: "verify", id: courier.id, approved: false, notes: reason.trim() || undefined }, t("rejectDone", { name })).then(onClose, () => undefined);
  }

  function suspend(reason: string) {
    if (!courier) return;
    // Closes on success; a refusal is reported by `run` and leaves the dialog open.
    run({ type: "suspend", id: courier.id, reason }, t("suspendDone", { name })).then(onClose, () => undefined);
  }

  return (
    <>
      <ConfirmDialog
        open={intent?.kind === "pause"}
        onOpenChange={(open) => !open && onClose()}
        title={t("pauseTitle", { name })}
        description={t("pauseDescription")}
        confirmLabel={t("pause")}
        confirmIcon={CirclePause}
        onConfirm={() => (courier ? run({ type: "pause", id: courier.id }, t("pauseDone", { name })) : undefined)}
      />

      <ConfirmDialog
        open={intent?.kind === "resume"}
        onOpenChange={(open) => !open && onClose()}
        title={t("resumeTitle", { name })}
        description={t("resumeDescription")}
        confirmLabel={t("resume")}
        confirmIcon={CirclePlay}
        onConfirm={() => (courier ? run({ type: "resume", id: courier.id }, t("resumeDone", { name })) : undefined)}
      />

      <ConfirmDialog
        open={intent?.kind === "activate"}
        onOpenChange={(open) => !open && onClose()}
        title={t("activateTitle", { name })}
        description={t("activateDescription")}
        confirmLabel={t("activate")}
        confirmIcon={UserCheck}
        onConfirm={() => (courier ? run({ type: "activate", id: courier.id }, t("activateDone", { name })) : undefined)}
      />

      <ConfirmDialog
        open={intent?.kind === "verify"}
        onOpenChange={(open) => !open && onClose()}
        title={t("verifyTitle", { name })}
        description={t("verifyDescription")}
        confirmLabel={t("verify")}
        confirmIcon={ShieldCheck}
        onConfirm={() => (courier ? run({ type: "verify", id: courier.id, approved: true }, t("verifyDone", { name })) : undefined)}
      />

      <Dialog open={intent?.kind === "reject"} onOpenChange={(open) => !open && !action.isPending && onClose()}>
        <DialogContent
          size="sm"
          title={t("rejectTitle", { name })}
          description={t("rejectDescription")}
          footer={
            <>
              <DialogClose asChild>
                <Button disabled={action.isPending}>{t("cancel")}</Button>
              </DialogClose>
              <Button type="submit" form={REJECT_FORM} variant="destructive" icon={ShieldX} loading={action.isPending}>
                {t("reject")}
              </Button>
            </>
          }
        >
          <RejectForm onSubmit={reject} />
        </DialogContent>
      </Dialog>

      <Dialog open={intent?.kind === "suspend"} onOpenChange={(open) => !open && !action.isPending && onClose()}>
        <DialogContent
          size="sm"
          title={t("suspendTitle", { name })}
          description={t("suspendDescription")}
          footer={
            <>
              <DialogClose asChild>
                <Button disabled={action.isPending}>{t("cancel")}</Button>
              </DialogClose>
              <Button type="submit" form={SUSPEND_FORM} variant="destructive" icon={Ban} loading={action.isPending}>
                {t("suspend")}
              </Button>
            </>
          }
        >
          <SuspendForm onSubmit={suspend} />
        </DialogContent>
      </Dialog>

      <AssignDeliveryDialog
        open={intent?.kind === "assign"}
        onOpenChange={(open) => !open && onClose()}
        courier={courier ? { name: courier.name, userId: courier.userId } : null}
      />
    </>
  );
}
