import { CheckCircle2, PackageCheck, Truck, Undo2, XCircle, type AppIcon } from "@/components/icons";
import type { MoneyFrancs } from "@/design-system";
import { codStepLabel } from "./components/order-bits";
import type { OrderActionKey, OrderDetail } from "./contract";
import type { OrdersT } from "./i18n";

// ============================================================
// How each transition is presented. The label, the confirmation
// text and the success message all describe what the endpoint
// really does (SellerOrderService), nothing more.
// ============================================================

export interface TransitionCopy {
  label: string;
  icon: AppIcon;
  /** Title of the confirmation dialog. */
  question: string;
  /** What the server will do. */
  consequence: string;
  done: string;
  tone: "default" | "danger";
}

const PRESENTATION: Record<OrderActionKey, Pick<TransitionCopy, "icon" | "tone">> = {
  confirm: { icon: CheckCircle2, tone: "default" },
  requestDelivery: { icon: Truck, tone: "default" },
  markShipped: { icon: Truck, tone: "default" },
  markDelivered: { icon: PackageCheck, tone: "default" },
  confirmReturn: { icon: Undo2, tone: "default" },
  cancel: { icon: XCircle, tone: "danger" },
};

/** The wording of every transition, in the language of `t`. */
export function transitions(t: OrdersT): Record<OrderActionKey, TransitionCopy> {
  const copy = (key: OrderActionKey): TransitionCopy => ({
    ...PRESENTATION[key],
    label: t(`transitions.${key}.label`),
    question: t(`transitions.${key}.question`),
    consequence: t(`transitions.${key}.consequence`),
    done: t(`transitions.${key}.done`),
  });
  return {
    confirm: copy("confirm"),
    requestDelivery: copy("requestDelivery"),
    markShipped: copy("markShipped"),
    markDelivered: copy("markDelivered"),
    confirmReturn: copy("confirmReturn"),
    cancel: copy("cancel"),
  };
}

/** Forward transitions, in the order they are tried for the main button. A parcel back from the customer comes first. */
const FORWARD: OrderActionKey[] = ["confirmReturn", "confirm", "requestDelivery", "markShipped", "markDelivered"];

/**
 * The one forward step to put forward, among those the server allows.
 * A confirmed order allows both "request delivery" and "mark shipped":
 * the request comes first unless a shipment already exists.
 */
export function primaryTransition(order: Pick<OrderDetail, "actions" | "delivery">): OrderActionKey | null {
  const allowed = FORWARD.filter((key) => order.actions[key]);
  if (allowed.includes("requestDelivery") && allowed.includes("markShipped")) {
    return order.delivery.shipmentStatus ? "markShipped" : "requestDelivery";
  }
  return allowed[0] ?? null;
}

/** The other allowed forward transitions, without the primary one. */
export function secondaryTransitions(order: Pick<OrderDetail, "actions" | "delivery">): OrderActionKey[] {
  const primary = primaryTransition(order);
  return FORWARD.filter((key) => order.actions[key] && key !== primary);
}

/**
 * What the total of the order is, once its payment is known: « Total à payer »
 * on a paid order asked again for money already received. `leftFrancs`: what
 * remains of an order paid in two steps, once one of them is settled.
 */
export function customerTotal(order: Pick<OrderDetail, "status" | "paymentStatus" | "codMixte">): { key: "due" | "paid" | "refunded" | "neutral"; leftFrancs: MoneyFrancs | null } {
  const { paymentStatus, status, codMixte } = order;
  if (paymentStatus === "paid") return { key: "paid", leftFrancs: null };
  if (paymentStatus === "refunded") return { key: "refunded", leftFrancs: null };
  // Being checked, or an order that ended without a sale: nothing is asked of the customer.
  if (paymentStatus === "hold" || ["canceled", "returned", "failed"].includes(status)) return { key: "neutral", leftFrancs: null };
  const left = codMixte && codMixte.deliveryFeePaid !== codMixte.productFeePaid ? (codMixte.deliveryFeePaid ? codMixte.productFeeFrancs : codMixte.deliveryFeeFrancs) : null;
  return { key: left === null ? "due" : "neutral", leftFrancs: left };
}

export interface Guidance {
  tone: "info" | "success" | "warning" | "danger";
  title: string;
  body: string;
}

/**
 * One sentence on where the order stands and who has to act. Built from the
 * status, the payment facts and the allowed actions; null when there is
 * nothing useful to add to the badges.
 */
export function orderGuidance(order: OrderDetail, t: OrdersT): Guidance | null {
  const { status, actions, codMixte } = order;

  // Closed orders: the badges say it all.
  if (["canceled", "delivered", "returned", "failed"].includes(status)) return null;

  if (actions.confirmReturn) {
    return {
      tone: "warning",
      title: t("guidance.returning.title"),
      body: t("guidance.returning.body"),
    };
  }

  if (actions.confirm) {
    return {
      tone: "info",
      title: t("guidance.confirm.title"),
      body: t("guidance.confirm.body"),
    };
  }

  const feesUnpaid = codMixte !== null && !(codMixte.deliveryFeePaid && codMixte.productFeePaid);

  if (status === "shipped" && !actions.markDelivered) {
    if (feesUnpaid) {
      const waiting =
        !codMixte.deliveryFeePaid && !codMixte.productFeePaid
          ? "both"
          : !codMixte.deliveryFeePaid
            ? "deliveryFee"
            : "product";
      return {
        tone: "warning",
        title: t("guidance.unpaid.title"),
        body: t("guidance.unpaid.body", { waiting }),
      };
    }
    if (!order.isDirect) {
      return {
        tone: "info",
        title: t("guidance.inDelivery.title"),
        body: t("guidance.inDelivery.body"),
      };
    }
  }

  if (codMixte !== null) {
    const step = codStepLabel(codMixte.step, t);
    if (step) return { tone: "info", title: t("bits.twoStepPayment"), body: `${step}.` };
  }

  return null;
}
