"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, PackageCheck } from "@/components/icons";
import { Alert, Button, ConfirmDialog, Dialog, DialogContent, FormField, Input, Select, Textarea, cn, formatMoneyFromCents } from "@/design-system";
import { useOneAtATime } from "@/features/agency/single-flight";
import { describeDriverFailure } from "../errors";
import { driverReference } from "../i18n";
import { FAILURE_CODES, type FailureCode } from "../missions/api";
import { articleDetailOf, collectionOf, type Mission, type MissionAction, type MissionDetail, type PickupStop } from "../missions/contract";
import { isOutcomeUnknown } from "@/lib/http/failure";
import { useCheckMissionCommand, useMissionCommand, type MissionCommand } from "../missions/hooks";
import { actionDone, actionLabel, failureReason } from "../missions/wording";

// What a courier does to a mission, and the dialogs that ask what the server
// needs for it: the code a boutique or a customer tells, the reason of a
// failure. A dialog stays open on a refusal and says why, in the words of the
// server; nothing is assumed done before the server has answered.

type Intent = "collect" | "deliver" | "fail" | "delay" | "refuse" | null;

/** Actions that are sent as they are; the others first ask for something. */
const DIRECT: MissionAction[] = ["accept", "start_transit", "mark_arrived"];

export interface MissionActions {
  /** Starts an action: sends it, or opens the dialog that completes it. */
  perform: (action: MissionAction) => void;
  /** The action being sent, to draw its button as busy. */
  busy: MissionAction | null;
  /** To render once in the screen. */
  dialogs: ReactNode;
}

/**
 * The actions of one mission. `pickups` are needed to confirm a collection
 * (the page of the mission has them; a list card opens the page instead).
 */
export function useMissionActions(mission: Mission | MissionDetail, options: { onDone?: (action: MissionAction) => void } = {}): MissionActions {
  const t = useTranslations("driver");
  const command = useMissionCommand();
  const check = useCheckMissionCommand();
  const [intent, setIntent] = useState<Intent>(null);
  const [busy, setBusy] = useState<MissionAction | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  /** Sends a command; true once the server has accepted it. */
  const send = useOneAtATime(async (request: MissionCommand): Promise<boolean> => {
    setBusy(request.type);
    setRefusal(null);
    try {
      try {
        await command.mutateAsync(request);
      } catch (error) {
        // No answer is not a refusal: the mission is read again, and a command
        // that shows on it is a success (UAT-012: delivered, told « connexion impossible »).
        if (!(isOutcomeUnknown(error) && (await check(request)))) throw error;
      }
      toast.success(actionDone(request.type, t));
      setIntent(null);
      options.onDone?.(request.type);
      return true;
    } catch (error) {
      const failure = describeDriverFailure(error, t);
      // In a dialog the refusal is written where the courier is looking.
      if (DIRECT.includes(request.type)) toast.error(failure.message);
      else setRefusal({ message: failure.message, uncertain: Boolean(failure.uncertain) });
      return false;
    } finally {
      setBusy(null);
    }
  });

  const perform = (action: MissionAction) => {
    setRefusal(null);
    switch (action) {
      case "accept":
      case "start_transit":
      case "mark_arrived":
        void send({ type: action, id: mission.id });
        return;
      case "confirm_collection":
        return setIntent("collect");
      case "mark_delivered":
        return setIntent("deliver");
      case "mark_failed":
        return setIntent("fail");
      case "signal_delay":
        return setIntent("delay");
      case "refuse":
        return setIntent("refuse");
    }
  };

  const close = (open: boolean) => {
    if (!open && busy === null) setIntent(null);
  };
  const pickups = "pickups" in mission ? mission.pickups : [];

  const dialogs = (
    <>
      <Dialog open={intent === "collect"} onOpenChange={close}>
        {intent === "collect" && (
          <CollectDialog pickups={pickups} busy={busy === "confirm_collection"} refusal={refusal} onConfirm={(productId, pickupCode) => send({ type: "confirm_collection", id: mission.id, productId, pickupCode })} />
        )}
      </Dialog>

      <Dialog open={intent === "deliver"} onOpenChange={close}>
        {intent === "deliver" && (
          <DeliverDialog
            mission={mission}
            codeIssued={"deliveryCodeIssued" in mission ? mission.deliveryCodeIssued : true}
            busy={busy === "mark_delivered"}
            refusal={refusal}
            onConfirm={(code) => send({ type: "mark_delivered", id: mission.id, code })}
          />
        )}
      </Dialog>

      <Dialog open={intent === "fail"} onOpenChange={close}>
        {intent === "fail" && <FailDialog busy={busy === "mark_failed"} refusal={refusal} onConfirm={(code, reason) => send({ type: "mark_failed", id: mission.id, code, reason })} />}
      </Dialog>

      <Dialog open={intent === "delay"} onOpenChange={close}>
        {intent === "delay" && <DelayDialog busy={busy === "signal_delay"} refusal={refusal} onConfirm={(reason) => send({ type: "signal_delay", id: mission.id, reason })} />}
      </Dialog>

      <ConfirmDialog
        open={intent === "refuse"}
        onOpenChange={close}
        title={t("actions.refuse.title")}
        description={
          <>
            {t("actions.refuse.body")}
            {refusal && <span className={cn("mt-2 block", refusal.uncertain ? "text-warning-fg" : "text-danger-fg")}>{refusal.message}</span>}
          </>
        }
        confirmLabel={actionLabel("refuse", t)}
        tone="danger"
        onConfirm={async () => {
          if (!(await send({ type: "refuse", id: mission.id }))) throw new Error("refused");
        }}
      />
    </>
  );

  return { perform, busy, dialogs };
}

// ── Dialogs ─────────────────────────────────────────────────

/** Why the last command did not go through; `uncertain` when no answer came and it may have. */
interface Refusal {
  message: string;
  uncertain: boolean;
}

function RefusalAlert({ refusal }: { refusal: Refusal | null }) {
  if (!refusal) return null;
  return <Alert tone={refusal.uncertain ? "warning" : "danger"} title={refusal.message} />;
}

function CollectDialog({ pickups, busy, refusal, onConfirm }: { pickups: PickupStop[]; busy: boolean; refusal: Refusal | null; onConfirm: (productId: string, pickupCode: string) => void }) {
  const t = useTranslations("driver");
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [asked, setAsked] = useState<string | null>(null);
  const toCollect = pickups.filter((pickup) => !pickup.collected);

  return (
    <DialogContent title={t("actions.collect.title")} description={t("actions.collect.description")}>
      <div className="flex flex-col gap-4">
        <RefusalAlert refusal={refusal} />
        {toCollect.length === 0 && <Alert tone="success" title={t("actions.collect.allCollected")} />}
        {toCollect.map((pickup) => {
          const product = pickup.products[0];
          const code = codes[pickup.id] ?? "";
          const missingCode = pickup.codeRequired && code.trim().length < 4;
          return (
            <form
              key={pickup.id}
              className="flex flex-col gap-3 rounded-panel border border-border p-3"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                if (!product || missingCode) return;
                setAsked(pickup.id);
                onConfirm(product.id, code);
              }}
            >
              <div className="min-w-0">
                <p className="text-body font-medium text-foreground">{pickup.name ?? t("place.pickupPoint")}</p>
                {pickup.address && <p className="text-label font-normal text-foreground-muted">{pickup.address}</p>}
              </div>
              {pickup.products.length > 0 && (
                <ul className="flex flex-col gap-1 text-label font-normal text-foreground">
                  {pickup.products.map((item) => (
                    <li key={item.id} className="flex justify-between gap-3">
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {item.name}
                        {articleDetailOf(item, t) && <span className="block text-meta text-foreground-muted">{articleDetailOf(item, t)}</span>}
                      </span>
                      <span className="shrink-0 text-foreground-muted tabular-nums">× {item.quantity}</span>
                    </li>
                  ))}
                </ul>
              )}
              {!product ? (
                <Alert tone="warning" title={t("actions.collect.noItem")} />
              ) : (
                <>
                  {pickup.codeRequired && (
                    <FormField label={t("actions.collect.code")} hint={t("actions.collect.codeHint")} required>
                      <Input
                        value={code}
                        onChange={(event) => setCodes((current) => ({ ...current, [pickup.id]: event.target.value.toUpperCase() }))}
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={10}
                        className="font-mono tracking-widest"
                      />
                    </FormField>
                  )}
                  <Button type="submit" variant="primary" icon={PackageCheck} loading={busy && asked === pickup.id} disabled={missingCode || (busy && asked !== pickup.id)} className="h-touch w-full">
                    {actionLabel("confirm_collection", t)}
                  </Button>
                </>
              )}
            </form>
          );
        })}
      </div>
    </DialogContent>
  );
}

function DeliverDialog({ mission, codeIssued, busy, refusal, onConfirm }: { mission: Mission; codeIssued: boolean; busy: boolean; refusal: Refusal | null; onConfirm: (code: string) => void }) {
  const t = useTranslations("driver");
  const [code, setCode] = useState("");
  const { amount, label } = collectionOf(mission, t);
  const ready = code.trim().length >= 4 && codeIssued;

  return (
    <DialogContent title={t("actions.deliver.title")} description={t("actions.deliver.description")}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (ready) onConfirm(code);
        }}
      >
        <RefusalAlert refusal={refusal} />
        {!codeIssued && <Alert tone="warning" title={t("actions.deliver.noCode")} />}

        <div className="rounded-panel border border-border bg-surface-subtle p-3">
          <p className="text-label text-foreground-muted">{t("actions.deliver.atHandover")}</p>
          {amount !== null && <p className="text-section-title font-semibold text-foreground tabular-nums">{formatMoneyFromCents(amount)}</p>}
          <p className="text-body text-foreground">{label}</p>
        </div>

        <FormField label={t("actions.deliver.code")} hint={t("actions.deliver.codeHint")} required>
          <Input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={10}
            disabled={!codeIssued}
            className="font-mono tracking-widest"
          />
        </FormField>

        <Button type="submit" variant="primary" icon={Check} loading={busy} disabled={!ready} className="h-touch w-full">
          {t("actions.deliver.submit")}
        </Button>
      </form>
    </DialogContent>
  );
}

function FailDialog({ busy, refusal, onConfirm }: { busy: boolean; refusal: Refusal | null; onConfirm: (code: FailureCode, reason: string) => void }) {
  const t = useTranslations("driver");
  const [code, setCode] = useState<FailureCode | "">("");
  const [reason, setReason] = useState("");

  return (
    <DialogContent title={t("actions.fail.title")} description={t("actions.fail.description")}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          // Without details, the agency reads the reason in the French of the reference catalogue, as before.
          if (code) onConfirm(code, reason.trim() || failureReason(code, driverReference));
        }}
      >
        <RefusalAlert refusal={refusal} />
        <FormField label={t("actions.fail.what")} required>
          <Select value={code} onChange={(event) => setCode(event.target.value as FailureCode | "")} placeholder={t("actions.fail.choose")} options={FAILURE_CODES.map((value) => ({ value, label: failureReason(value, t) }))} />
        </FormField>
        <FormField label={t("actions.fail.details")} hint={t("actions.fail.detailsHint")}>
          <Textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={3} />
        </FormField>
        <Button type="submit" variant="destructive" loading={busy} disabled={!code} className="h-touch w-full">
          {actionLabel("mark_failed", t)}
        </Button>
      </form>
    </DialogContent>
  );
}

function DelayDialog({ busy, refusal, onConfirm }: { busy: boolean; refusal: Refusal | null; onConfirm: (reason: string) => void }) {
  const t = useTranslations("driver");
  const [reason, setReason] = useState("");

  return (
    <DialogContent title={t("actions.delay.title")} description={t("actions.delay.description")}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          onConfirm(reason);
        }}
      >
        <RefusalAlert refusal={refusal} />
        <FormField label={t("actions.delay.reason")} hint={t("actions.delay.reasonHint")}>
          <Textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={3} />
        </FormField>
        <Button type="submit" variant="primary" loading={busy} className="h-touch w-full">
          {actionLabel("signal_delay", t)}
        </Button>
      </form>
    </DialogContent>
  );
}
