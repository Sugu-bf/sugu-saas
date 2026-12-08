import {
  BadgeCheck,
  Ban,
  CircleCheckBig,
  Hourglass,
  Inbox,
  MapPin,
  PackageCheck,
  PackageX,
  Truck,
  Undo2,
  UserCheck,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import type { Tone } from "@/design-system";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { formatDayTime } from "../format";
import { agencyText } from "../i18n";
import { displayStatusOf, type DeliveryDetail, type JourneyStep } from "./contract";

// ============================================================
// Presentation of where a delivery stands. The steps, their
// order, which is done, current or upcoming and their dates all
// come from the backend (`journey`, AgencyShipmentService::
// journeyOf). This file only words them and chooses icons and
// tones: it adds no step and dates nothing.
// ============================================================

export interface JourneyStepView {
  key: string;
  title: string;
  /** One sentence about the step, for the timeline. */
  summary: string | null;
  icon: LucideIcon;
  status: JourneyStep["status"];
  tone: Tone;
  /** ISO timestamp for `<time>`; null when nothing was recorded or nothing happened yet. */
  dateTime: string | null;
  /** What to print for the date; null for a step that has not happened. */
  dateLabel: string | null;
}

export interface JourneyView {
  /** What the banner says of the delivery as a whole. */
  headline: string;
  summary: string;
  icon: LucideIcon;
  tone: Tone;
  steps: JourneyStepView[];
  /** The steps of the banner: the timeline without the agency's own decision. */
  milestones: JourneyStepView[];
}

/** Printed for a step known to be reached at a moment the backend did not record. */
export const undatedLabel = (locale: string = DEFAULT_LOCALE): string => agencyText(locale)("journey.undated");
export const UNDATED_LABEL = undatedLabel();

type Source = Pick<DeliveryDetail, "status" | "awaitingDecision" | "late" | "manual" | "courier" | "pickup" | "journey">;
type T = ReturnType<typeof agencyText>;

const HEADLINE: Record<string, { key: HeadlineKey; summary?: (delivery: Source, t: T) => string; icon: LucideIcon; tone: Tone }> = {
  to_accept: { key: "toAccept", icon: Inbox, tone: "warning" },
  pending: { key: "pending", icon: UserPlus, tone: "warning" },
  awaiting_fee_payment: { key: "awaitingFeePayment", icon: Hourglass, tone: "warning" },
  assigned: {
    key: "assigned",
    summary: (delivery, t) =>
      delivery.pickup?.name
        ? t("journey.headline.assigned.summaryFrom", { courier: delivery.courier?.name ?? t("journey.theCourier"), shop: delivery.pickup.name })
        : t("journey.headline.assigned.summary", { courier: delivery.courier?.name ?? t("journey.theCourier") }),
    icon: UserCheck,
    tone: "info",
  },
  picked_up: { key: "pickedUp", icon: PackageCheck, tone: "success" },
  in_transit: { key: "inTransit", icon: Truck, tone: "success" },
  arrived: { key: "arrived", icon: MapPin, tone: "success" },
  delivered: { key: "delivered", icon: CircleCheckBig, tone: "success" },
  delivery_failed: { key: "deliveryFailed", icon: PackageX, tone: "danger" },
  returning: {
    key: "returning",
    summary: (delivery, t) => t("journey.headline.returning.summary", { shop: delivery.pickup?.name ?? t("journey.theShop") }),
    icon: Undo2,
    tone: "danger",
  },
  returned: { key: "returned", icon: Undo2, tone: "neutral" },
  canceled: { key: "canceled", icon: Ban, tone: "neutral" },
};

type HeadlineKey = "toAccept" | "pending" | "awaitingFeePayment" | "assigned" | "pickedUp" | "inTransit" | "arrived" | "delivered" | "deliveryFailed" | "returning" | "returned" | "canceled";

function wording(step: JourneyStep, delivery: Source, t: T): { title: string; summary: string | null; icon: LucideIcon } {
  const upcoming = step.status === "upcoming";
  const shop = delivery.pickup?.name;
  switch (step.key) {
    case "received":
      return delivery.manual
        ? { title: t("journey.steps.received.manualTitle"), summary: t("journey.steps.received.manualSummary"), icon: Inbox }
        : {
            title: t("journey.steps.received.title"),
            summary: shop ? t("journey.steps.received.summaryFrom", { shop }) : t("journey.steps.received.summary"),
            icon: Inbox,
          };
    case "accepted":
      return { title: t("journey.steps.accepted.title"), summary: upcoming ? t("journey.steps.accepted.upcoming") : t("journey.steps.accepted.done"), icon: BadgeCheck };
    case "assigned":
      return {
        title: t("journey.steps.assigned.title"),
        summary: upcoming ? t("journey.steps.assigned.upcoming") : delivery.courier ? t("journey.steps.assigned.done", { courier: delivery.courier.name }) : null,
        icon: UserCheck,
      };
    case "picked_up":
      return {
        title: t("journey.steps.pickedUp.title"),
        summary: upcoming ? t("journey.steps.pickedUp.upcoming") : shop ? t("journey.steps.pickedUp.doneFrom", { shop }) : t("journey.steps.pickedUp.done"),
        icon: PackageCheck,
      };
    case "in_transit":
      return {
        title: t("journey.steps.inTransit.title"),
        summary: upcoming ? t("journey.steps.inTransit.upcoming") : delivery.status === "arrived" ? t("journey.steps.inTransit.arrived") : t("journey.steps.inTransit.done"),
        icon: Truck,
      };
    case "delivered":
      return { title: t("journey.steps.delivered.title"), summary: upcoming ? t("journey.steps.delivered.upcoming") : t("journey.steps.delivered.done"), icon: CircleCheckBig };
    case "delivery_failed":
      return { title: t("journey.steps.deliveryFailed.title"), summary: t("journey.steps.deliveryFailed.done"), icon: PackageX };
    case "returning":
      return { title: t("journey.steps.returning.title"), summary: upcoming ? null : t("journey.steps.returning.done"), icon: Undo2 };
    case "returned":
      return { title: t("journey.steps.returned.title"), summary: upcoming ? t("journey.steps.returned.upcoming") : t("journey.steps.returned.done"), icon: Undo2 };
    case "canceled":
    case "cancelled":
      return { title: t("journey.steps.canceled.title"), summary: t("journey.steps.canceled.done"), icon: Ban };
    default:
      return { title: step.key, summary: null, icon: Inbox };
  }
}

function toneOf(step: JourneyStep, viewTone: Tone): Tone {
  if (step.status === "upcoming") return "neutral";
  if (step.key === "delivery_failed" || step.key === "returning") return "danger";
  if (step.key === "returned" || step.key === "canceled" || step.key === "cancelled") return "neutral";
  return step.status === "current" ? viewTone : "success";
}

/**
 * What the page shows of a delivery's way. Null when the backend sent no
 * journey: the page then draws no progress rather than inventing one.
 */
export function buildJourneyView(delivery: Source, locale: string = DEFAULT_LOCALE): JourneyView | null {
  const t = agencyText(locale);
  const { journey } = delivery;
  if (!journey || journey.steps.length === 0) return null;

  const status = displayStatusOf(delivery);
  const state = HEADLINE[status === "cancelled" ? "canceled" : status] ?? HEADLINE.pending;
  // A delivery past its promised time is a warning, whatever its step — unless it is over.
  const tone: Tone = delivery.late && journey.state === "in_progress" ? "warning" : state.tone;

  const steps = journey.steps.map((step): JourneyStepView => {
    const words = wording(step, delivery, t);
    const reached = step.status !== "upcoming";
    // A timestamp that does not parse is not a date: it is shown as not recorded.
    const dated = reached && step.at !== null && !Number.isNaN(new Date(step.at).getTime());
    return {
      key: step.key,
      title: words.title,
      summary: words.summary,
      icon: words.icon,
      status: step.status,
      tone: toneOf(step, tone),
      dateTime: dated ? step.at : null,
      dateLabel: !reached ? null : dated ? formatDayTime(step.at, undefined, locale) : undatedLabel(locale),
    };
  });

  return {
    headline: t(`journey.headline.${state.key}.title`),
    summary: state.summary ? state.summary(delivery, t) : t(`journey.headline.${state.key}.summary`),
    icon: state.icon,
    tone,
    steps,
    milestones: steps.filter((step) => step.key !== "accepted"),
  };
}
