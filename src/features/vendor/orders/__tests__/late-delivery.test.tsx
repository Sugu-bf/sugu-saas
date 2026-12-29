import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import laravel from "../../../../../e2e/orders/laravel-order-tracking.json";
import { OrderPayment } from "../components/order-bits";
import { OrderTrackingBanner, OrderTrackingSteps } from "../components/order-tracking";
import { parseOrderCounts, parseOrderDetail, parseOrderListItem, type OrderTracking } from "../contract";
import { buildTrackingView, type TrackingI18n } from "../tracking";
import { customerTotal } from "../workflow";
import { testTranslator } from "@/tests/intl";
import { detailPayload, listRow } from "./fixtures";

// What the orders screens say when a parcel drags on, and that they never
// contradict themselves: paid / to pay, canceled / payment awaited, on its
// way / at the door.

const I18N: TrackingI18n = { t: testTranslator("vendorOrders") as unknown as TrackingI18n["t"], locale: "fr" };
const scenarios = laravel.scenarios as Record<string, OrderTracking>;
const onTheRoad = Object.values(scenarios).find((tracking) => tracking.state === "in_progress" && tracking.steps[tracking.current ?? -1]?.key === "in_transit" && tracking.next !== null)!;
const LATE = { since: "2026-06-27T08:45:00.000000Z", days: 185 };
const base = detailPayload();

const shipped = (delivery: Record<string, unknown>, tracking: OrderTracking = onTheRoad) =>
  parseOrderDetail(detailPayload({ statusCode: "shipped", tracking, delivery: { ...(base.delivery as Record<string, unknown>), ...delivery } }));
const viewOf = (order: ReturnType<typeof shipped>) => buildTrackingView(order, I18N)!;

describe("a parcel on the road for too long", () => {
  it("warns the seller and says who to call, instead of « rien à faire »", () => {
    const view = viewOf(shipped({ shipmentStatus: "in_transit", late: LATE }));
    expect(view).toMatchObject({ tone: "warning", late: { days: 185 }, next: null });
    const { container } = render(
      <>
        <OrderTrackingBanner view={view} lateActions={<button type="button">Appeler</button>} />
        <OrderTrackingSteps view={view} />
      </>,
    );
    expect(screen.getByText("En livraison depuis 185 jours : ce n'est pas normal")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Appeler" })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/rien à faire/);
  });

  it("does not have the courier still at the door weeks later", () => {
    const view = viewOf(shipped({ shipmentStatus: "arrived", late: LATE }));
    expect(view.current?.summary).toBe("Le coursier a signalé son arrivée, mais la livraison n'a jamais été validée.");
  });

  it("says nothing of it before the server does, nor once the order is closed or on its way back", () => {
    expect(viewOf(shipped({ shipmentStatus: "in_transit" })).late).toBeNull();
    expect(viewOf(shipped({ shipmentStatus: "returning", late: LATE })).late).toBeNull();
    const done = Object.values(scenarios).find((tracking) => tracking.state === "completed")!;
    expect(viewOf(shipped({ shipmentStatus: "delivered", late: LATE }, done)).late).toBeNull();
  });

  it("reads the row of the list, and the two counters only when the server has them", () => {
    expect(parseOrderListItem(listRow({ lateDelivery: LATE })).lateDelivery).toEqual(LATE);
    expect(parseOrderListItem(listRow()).lateDelivery).toBeNull();
    expect(parseOrderListItem(listRow({ items: [{ name: "Clé USB", quantity: 1, image: "https://cdn.test/a.webp" }] })).itemsPreview?.image).toBe("https://cdn.test/a.webp");
    expect(parseOrderCounts({ total: 3, byStatus: { pending: 1 }, toHandle: 1, late: 2 })).toMatchObject({ toHandle: 1, late: 2 });
    expect(parseOrderCounts({ total: 3, byStatus: { pending: 1 } }).toHandle).toBeUndefined();
  });
});

describe("one fact, said once and the same everywhere", () => {
  it("has the courier at the door, not on the way, once arrived", () => {
    const view = viewOf(shipped({ shipmentStatus: "arrived" }));
    expect(view.current?.title).toBe("Arrivé chez le client");
    expect(view.steps.find((step) => step.status === "current")?.title).toBe("Arrivé chez le client");
    expect(viewOf(shipped({ shipmentStatus: "in_transit" })).current?.title).not.toBe("Arrivé chez le client");
  });

  it("does not repeat in the journey what the banner says", () => {
    const view = viewOf(shipped({ shipmentStatus: "in_transit" }));
    render(
      <>
        <OrderTrackingBanner view={view} />
        <OrderTrackingSteps view={view} />
      </>,
    );
    expect(screen.getAllByText(new RegExp(view.next!.summary!.slice(0, 40)))).toHaveLength(1);
    expect(screen.getAllByText(view.current!.summary!)).toHaveLength(1);
  });

  it("expects no payment from an order that ended unpaid", () => {
    const { rerender } = render(<OrderPayment paymentStatus="pending" orderStatus="canceled" codFlow={null} codStep={null} />);
    expect(screen.getByText("Non payée")).toBeInTheDocument();
    rerender(<OrderPayment paymentStatus="failed" orderStatus="canceled" codFlow="legacy" codStep={null} />);
    expect(screen.getByText("Non payée")).toBeInTheDocument();
    expect(screen.queryByText("Espèces à la livraison")).toBeNull();
    rerender(<OrderPayment paymentStatus="pending" orderStatus="pending" codFlow={null} codStep={null} />);
    expect(screen.getByText("Paiement attendu")).toBeInTheDocument();
    // Money was taken: that stays said, canceled or not.
    rerender(<OrderPayment paymentStatus="paid" orderStatus="canceled" codFlow={null} codStep={null} />);
    expect(screen.getByText("Payée")).toBeInTheDocument();
  });

  it("names the total after its payment, and what is left of one paid in two steps", () => {
    const order = (statusCode: string, paymentStatus: string, cod_mixte: unknown = null) =>
      customerTotal(parseOrderDetail(detailPayload({ statusCode, cod_mixte, pricing: { ...(base.pricing as Record<string, unknown>), paymentStatus } })));
    const twoSteps = { isCodMixte: true, currentStep: "awaiting_inspection", deliveryFeeAmount: 1500, productFeeAmount: 10000 };
    expect(order("shipped", "paid")).toEqual({ key: "paid", leftFrancs: null });
    expect(order("shipped", "cod_pending").key).toBe("due");
    expect(order("canceled", "pending").key).toBe("neutral");
    expect(order("canceled", "refunded").key).toBe("refunded");
    expect(order("shipped", "partial", { ...twoSteps, deliveryFeePaid: true, productFeePaid: false })).toEqual({ key: "neutral", leftFrancs: 10000 });
    expect(order("confirmed", "pending", { ...twoSteps, deliveryFeePaid: false, productFeePaid: false })).toEqual({ key: "due", leftFrancs: null });
  });

  it("says how the order is paid, and nothing when the server does not", () => {
    const method = (paymentMethod: unknown, isDirect = false) => parseOrderDetail(detailPayload({ isDirect, pricing: { ...(base.pricing as Record<string, unknown>), paymentMethod } })).paymentMethod;
    expect([method("Cash (COD)"), method("Mobile Money"), method(null)]).toEqual(["cash", "mobile_money", null]);
    // A sale at the counter: « Mobile Money » is a default there, not a fact.
    expect(method("Mobile Money", true)).toBeNull();
  });
});
