import {
  BadgeCheck,
  Ban,
  Bike,
  CircleCheckBig,
  CircleDashed,
  CircleX,
  ClipboardCheck,
  HandCoins,
  HandHelping,
  Handshake,
  MapPinCheck,
  PackageCheck,
  PackageOpen,
  PackageSearch,
  PackageX,
  Receipt,
  ShoppingBag,
  TriangleAlert,
  Truck,
  Undo2,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Tone } from "@/design-system";
import { formatOrderDateTime } from "./components/order-bits";
import type { OrderDetail, OrderTrackingStep, PickupCode } from "./contract";

// ============================================================
// Presentation of the order tracking. The steps, their order,
// their wording, the current and next ones and the progress all
// come from the backend (`tracking`, OrderTimelineProjection).
// This file only chooses icons, tones and date formats. It
// rewords or completes the backend's steps in three cases only,
// each from a fact the page holds (see `buildTrackingView`):
// a COD order confirmed without the seller, a handoff the seller
// has just confirmed, a parcel on its way back.
// ============================================================

export type TrackingStepStatus = "done" | "current" | "upcoming";

export interface TrackingStepView {
  /** Stable React key. */
  id: string;
  key: string;
  icon: LucideIcon;
  title: string;
  summary: string | null;
  status: TrackingStepStatus;
  tone: Tone;
  /** An event outside the normal journey: cancellation, failed delivery, return. */
  exception: boolean;
  /** The boutique the step is about; null for a step of the whole order. */
  storeId: string | null;
  /** ISO timestamp for `<time>`; null when nothing was recorded or nothing happened yet. */
  dateTime: string | null;
  /** What to print for the date; null for a step that has not happened. */
  dateLabel: string | null;
}

export interface TrackingView {
  /** `tracking`: backend projection. `timeline`: older backend, steps shown as received. */
  source: "tracking" | "timeline";
  /** What the banner says about the order as a whole. */
  stateLabel: string;
  tone: Tone;
  current: TrackingStepView | null;
  next: TrackingStepView | null;
  progress: { done: number; total: number } | null;
  steps: TrackingStepView[];
}

/** Printed for a step known to be reached at a moment the backend did not record. */
export const UNDATED_LABEL = "Date non enregistrée";

const STATE: Record<string, { label: string; tone: Tone }> = {
  in_progress: { label: "Étape en cours", tone: "info" },
  completed: { label: "Parcours terminé", tone: "success" },
  canceled: { label: "Parcours interrompu", tone: "danger" },
  failed: { label: "Parcours interrompu", tone: "danger" },
  returned: { label: "Parcours interrompu", tone: "warning" },
};

/** Order status → tracking state, for a backend that sends no `tracking`. */
const STATE_OF_STATUS: Record<string, string> = {
  delivered: "completed",
  canceled: "canceled",
  failed: "failed",
  returned: "returned",
};

const ICON: Record<string, LucideIcon> = {
  placed: ShoppingBag,
  vendor_confirmed: ClipboardCheck,
  preparing: PackageOpen,
  agency_accepted: BadgeCheck,
  agency_refused: Ban,
  courier_assigned: Bike,
  delivery_fee_paid: HandCoins,
  collected: PackageCheck,
  vendor_handoff: Handshake,
  in_transit: Truck,
  awaiting_inspection: PackageSearch,
  product_fee_paid: Wallet,
  delivered: MapPinCheck,
  delivery_failed: PackageX,
  canceled: CircleX,
  returning: Undo2,
  returned: Undo2,
  incident: TriangleAlert,
};

const EXCEPTION_KEYS = ["canceled", "returning", "returned", "delivery_failed", "agency_refused", "incident"];

/** A manual sale is recorded by the seller and can be handed over at the counter. */
const MANUAL_ICON: Record<string, LucideIcon> = { placed: Receipt, delivered: HandHelping };

function iconOf(key: string, manual: boolean, completed: boolean): LucideIcon {
  if (manual && MANUAL_ICON[key]) return MANUAL_ICON[key];
  if (key === "delivered" && completed) return CircleCheckBig;
  return ICON[key] ?? CircleDashed;
}

function toneOf(status: TrackingStepStatus, exception: boolean, viewTone: Tone): Tone {
  if (status === "upcoming") return "neutral";
  if (status === "current") return exception && viewTone === "info" ? "warning" : viewTone;
  // A past exception stays visible as one; everything else reached is done.
  return exception ? "warning" : "success";
}

interface RawStep {
  key: string;
  title: string;
  summary: string | null;
  exception: boolean;
  status: TrackingStepStatus;
  timestamp: string | null;
  storeId: string | null;
}

function toView(step: RawStep, index: number, manual: boolean, state: string, viewTone: Tone): TrackingStepView {
  const reached = step.status !== "upcoming";
  // A timestamp that does not parse is not a date: it is shown as not recorded.
  const dated = reached && step.timestamp !== null && !Number.isNaN(new Date(step.timestamp).getTime());
  return {
    id: `${step.key}-${step.storeId ?? ""}-${index}`,
    key: step.key,
    icon: iconOf(step.key, manual, state === "completed"),
    title: step.title,
    summary: step.summary,
    status: step.status,
    tone: toneOf(step.status, step.exception, viewTone),
    exception: step.exception,
    storeId: step.storeId,
    dateTime: dated ? step.timestamp : null,
    dateLabel: !reached ? null : dated ? formatOrderDateTime(step.timestamp) : UNDATED_LABEL,
  };
}

const fromTracking = (step: OrderTrackingStep): RawStep => ({
  key: step.key,
  title: step.title,
  summary: step.summary,
  exception: step.kind === "exception",
  status: step.status,
  timestamp: step.timestamp,
  storeId: step.store_id,
});

type TrackedOrder = Pick<OrderDetail, "tracking" | "timeline" | "status" | "isDirect"> &
  Partial<Pick<OrderDetail, "confirmedAutomatically" | "returning" | "actions">>;

/**
 * What the detail page shows of the tracking. Null when the backend sent no
 * step at all: the page then says so instead of drawing an empty journey.
 *
 * `handoffs`: the pickup codes of the seller's boutiques, read apart from the
 * order. A handoff confirmed there shows at once in the journey (UAT-011).
 */
export function buildTrackingView(order: TrackedOrder, handoffs: PickupCode[] = []): TrackingView | null {
  const view = backendView(order);
  if (!view) return null;
  return returningView(order, handoffView(autoConfirmedView(order, view), handoffs));
}

// ── Corrections from what the page knows ────────────────────

/** UAT-009: a legacy COD order is confirmed at checkout. Its seller confirmed nothing. */
export const AUTO_CONFIRMED = {
  title: "Commande confirmée automatiquement",
  summary: "Commande confirmée automatiquement (paiement à la livraison). Vérifiez la disponibilité des articles en préparant le colis.",
};

function autoConfirmedView(order: TrackedOrder, view: TrackingView): TrackingView {
  if (!order.confirmedAutomatically) return view;
  return mapSteps(view, (step) => (step.key === "vendor_confirmed" && step.status !== "upcoming" ? { ...step, ...AUTO_CONFIRMED } : step));
}

/**
 * UAT-011: the handoff the seller confirmed is done, even before the order is
 * read again. The step leaves the steps to come, takes its date, and the next
 * step is the first one still to come.
 */
function handoffView(view: TrackingView, handoffs: PickupCode[]): TrackingView {
  const handedAt = (step: TrackingStepView) => {
    const own = step.storeId ? handoffs.filter((code) => code.store_id === step.storeId) : handoffs;
    return own.length > 0 && own.every((code) => code.vendor_handoff_at) ? (own[0].vendor_handoff_at ?? null) : null;
  };
  const stale = view.steps.filter((step) => step.key === "vendor_handoff" && step.status === "upcoming" && handedAt(step));
  if (stale.length === 0) return view;

  const done = stale.map((step) => {
    const at = handedAt(step);
    return { ...step, status: "done" as const, tone: "success" as const, summary: "Vous avez confirmé la remise du colis au coursier.", dateTime: at, dateLabel: formatOrderDateTime(at) };
  });
  const rest = view.steps.filter((step) => !stale.includes(step));
  const firstUpcoming = rest.findIndex((step) => step.status === "upcoming");
  const at = firstUpcoming === -1 ? rest.length : firstUpcoming;
  const steps = [...rest.slice(0, at), ...done, ...rest.slice(at)];
  const next = view.next && stale.includes(view.next) ? (rest.slice(at).find((step) => step.status === "upcoming") ?? null) : view.next;
  const progress = view.progress ? { ...view.progress, done: Math.min(view.progress.total, view.progress.done + done.length) } : null;
  return { ...view, steps, next, progress };
}

/**
 * UAT-011 (H): a parcel refused at the door is on its way back. The journey no
 * longer heads for the customer: the order stands on the return, and what the
 * seller does next is to confirm it is back.
 */
export const RETURNING = {
  current: { title: "Colis en retour vers votre boutique", summary: "Le colis n'a pas été remis au client : il revient vers votre boutique." },
  next: { title: "Confirmer la réception du retour", summary: "À faire dès que le colis est de retour dans votre boutique." },
};

function returningView(order: TrackedOrder, view: TrackingView): TrackingView {
  // An order already closed (returned, canceled) says so itself.
  const closed = order.tracking ? order.tracking.state !== "in_progress" : Boolean(STATE_OF_STATUS[order.status]);
  if (!order.returning || closed) return view;

  const reached = view.steps.filter((step) => step.status !== "upcoming").map((step) => (step.status === "current" ? { ...step, status: "done" as const, tone: toneOf("done", step.exception, "warning") } : step));
  const current: TrackingStepView = {
    id: "returning-current",
    key: "returning",
    icon: Undo2,
    ...RETURNING.current,
    status: "current",
    tone: "warning",
    exception: true,
    storeId: null,
    dateTime: null,
    dateLabel: null,
  };
  const next: TrackingStepView | null = order.actions?.confirmReturn
    ? { id: "returning-next", key: "returned", icon: Undo2, ...RETURNING.next, status: "upcoming", tone: "neutral", exception: true, storeId: null, dateTime: null, dateLabel: null }
    : null;

  return {
    ...view,
    stateLabel: "Retour en cours",
    tone: "warning",
    current,
    next,
    // The order will not reach the customer: no progress towards it is drawn.
    progress: null,
    steps: [...reached, current, ...(next ? [next] : [])],
  };
}

function mapSteps(view: TrackingView, change: (step: TrackingStepView) => TrackingStepView): TrackingView {
  const steps = view.steps.map(change);
  const same = (step: TrackingStepView | null) => (step ? (steps[view.steps.indexOf(step)] ?? step) : null);
  return { ...view, steps, current: same(view.current), next: same(view.next) };
}

// ── The backend's view ──────────────────────────────────────

function backendView(order: TrackedOrder): TrackingView | null {
  const { tracking } = order;

  if (tracking) {
    if (tracking.steps.length === 0) return null;

    const state = STATE[tracking.state] ?? STATE.in_progress;
    const manual = tracking.flow !== "marketplace" && tracking.flow !== "cod_mixte";
    const steps = tracking.steps.map((step, index) => toView(fromTracking(step), index, manual, tracking.state, state.tone));
    const current = tracking.current === null ? null : (steps[tracking.current] ?? null);

    return {
      source: "tracking",
      stateLabel: state.label,
      // An open order standing on an exception (failed attempt) is a warning.
      tone: current && current.exception && state.tone === "info" ? "warning" : state.tone,
      current,
      next: tracking.next === null ? null : (steps[tracking.next] ?? null),
      progress: tracking.progress,
      steps,
    };
  }

  // Older backend: `canonical_timeline` as received, in its order and with its
  // labels. It gives no expected path, so no progress is drawn from it.
  if (order.timeline.length === 0) return null;

  const stateCode = STATE_OF_STATUS[order.status] ?? "in_progress";
  const state = STATE[stateCode];
  const steps = order.timeline.map((step, index) =>
    toView(
      {
        key: step.key,
        title: step.label,
        summary: step.description,
        exception: EXCEPTION_KEYS.includes(step.key),
        status: step.status,
        timestamp: step.timestamp,
        storeId: step.store_id,
      },
      index,
      order.isDirect,
      stateCode,
      state.tone,
    ),
  );

  return {
    source: "timeline",
    stateLabel: state.label,
    tone: state.tone,
    current: steps.find((step) => step.status === "current") ?? null,
    next: steps.find((step) => step.status === "upcoming") ?? null,
    progress: null,
    steps,
  };
}
