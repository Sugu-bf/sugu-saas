import { describe, expect, it } from "vitest";
import laravel from "../../../../../e2e/orders/laravel-order-tracking.json";
import { articleDetail } from "../components/order-bits";
import { parseOrderDetail, type OrderTracking, type PickupCode } from "../contract";
import { autoConfirmedText, buildTrackingView as buildView, returningText, type TrackingI18n } from "../tracking";
import { testTranslator } from "@/tests/intl";
import { detailPayload } from "./fixtures";

const I18N: TrackingI18n = { t: testTranslator("vendorOrders") as unknown as TrackingI18n["t"], locale: "fr" };
const buildTrackingView = (order: Parameters<typeof buildView>[0], handoffs?: Parameters<typeof buildView>[2]) => buildView(order, I18N, handoffs);
const AUTO_CONFIRMED = autoConfirmedText(I18N.t);
const RETURNING = returningText(I18N.t);

const scenarios = laravel.scenarios as Record<string, OrderTracking>;
const base = detailPayload();
const pricing = (paymentMethod: string) => ({ ...(base.pricing as Record<string, unknown>), paymentMethod, paymentStatus: "pending" });

/** A legacy cash-on-delivery order: confirmed at checkout (`confirmed_at`), its seller confirmed nothing. */
const legacyCod = (overrides: Record<string, unknown> = {}) => parseOrderDetail(detailPayload({ statusCode: "confirmed", status: "confirmed", pricing: pricing("Cash (COD)"), ...overrides }));

describe("an order confirmed at checkout (UAT-009)", () => {
  it("is told apart from one its seller confirmed", () => {
    expect(legacyCod().confirmedAutomatically).toBe(true);
    expect(legacyCod({ vendor_confirmed_at: "2026-10-08T10:00:00Z" }).confirmedAutomatically).toBe(false);
    expect(legacyCod({ cod_flow_type: "mixte" }).confirmedAutomatically).toBe(false);
    expect(legacyCod({ cod_mixte: { isCodMixte: true, currentStep: "awaiting_vendor" } }).confirmedAutomatically).toBe(false);
    expect(legacyCod({ pricing: pricing("Mobile Money") }).confirmedAutomatically).toBe(false);
    expect(legacyCod({ isDirect: true }).confirmedAutomatically).toBe(false);
  });

  it("says so in the journey, never that the seller confirmed the articles", () => {
    const view = buildTrackingView(legacyCod({ tracking: scenarios.marketplace_collected }));
    const step = view?.steps.find((candidate) => candidate.key === "vendor_confirmed");
    expect(step).toMatchObject({ title: AUTO_CONFIRMED.title, summary: AUTO_CONFIRMED.summary });
    expect(AUTO_CONFIRMED.summary).toContain("Commande confirmée automatiquement (paiement à la livraison)");
    expect(JSON.stringify(view)).not.toContain("La disponibilité des articles est confirmée.");
  });

  it("leaves a step still to come as the backend words it", () => {
    const view = buildTrackingView(legacyCod({ tracking: scenarios.marketplace_pending }));
    expect(view?.steps.find((candidate) => candidate.key === "vendor_confirmed")?.title).toBe("Commande confirmée");
  });
});

describe("a handoff the seller just confirmed (UAT-011)", () => {
  const code = (handedAt: string | null): PickupCode => ({ store_id: "s1", pickup_code: "BTQ1", status: "collected", vendor_handoff_at: handedAt });
  const order = () => parseOrderDetail(detailPayload({ tracking: scenarios.marketplace_collected }));

  it("is done in the journey, and the next step is the delivery", () => {
    const before = buildTrackingView(order());
    expect(before?.next?.key).toBe("vendor_handoff");

    const view = buildTrackingView(order(), [code("2026-10-01T10:05:00.000000Z")]);
    const handoff = view?.steps.find((step) => step.key === "vendor_handoff");
    expect(handoff).toMatchObject({ status: "done", dateTime: "2026-10-01T10:05:00.000000Z" });
    expect(view?.next?.key).toBe("in_transit");
    expect(view?.progress).toEqual({ done: (before?.progress?.done ?? 0) + 1, total: before?.progress?.total });
  });

  it("stays to come while a code is not handed over", () => {
    expect(buildTrackingView(order(), [code(null)])?.next?.key).toBe("vendor_handoff");
  });
});

describe("a parcel on its way back (UAT-011, H)", () => {
  const returning = (actions: Record<string, unknown>) =>
    buildTrackingView(
      parseOrderDetail(
        detailPayload({
          statusCode: "shipped",
          status: "shipped",
          tracking: scenarios.marketplace_collected,
          delivery: { ...(base.delivery as Record<string, unknown>), shipmentStatus: "returning" },
          actions: { confirm: false, cancel: false, requestDelivery: false, markShipped: false, markDelivered: false, ...actions },
        }),
      ),
    );

  it("stands on the return, and the next step is to confirm it is back", () => {
    const view = returning({ confirmReturn: true });
    expect(view).toMatchObject({ stateLabel: "Retour en cours", tone: "warning", progress: null });
    expect(view?.current).toMatchObject({ title: "Colis en retour vers votre boutique", status: "current" });
    expect(view?.next).toMatchObject({ title: "Confirmer la réception du retour", status: "upcoming" });
    expect(view?.steps.some((step) => step.key === "in_transit" || step.key === "delivered")).toBe(false);
    expect(RETURNING.next.title).toBe("Confirmer la réception du retour");
  });

  it("is read from the action alone too", () => {
    const order = parseOrderDetail(detailPayload({ actions: { confirm: false, cancel: false, requestDelivery: false, markShipped: false, markDelivered: false, confirmReturn: true } }));
    expect(order.returning).toBe(true);
    expect(parseOrderDetail(detailPayload()).returning).toBe(false);
  });
});

describe("the variant of an article (UAT-015)", () => {
  it("is shown with its reference, « Standard » says nothing", () => {
    const order = parseOrderDetail(
      detailPayload({
        items: [
          { id: "i1", name: "Pagne tissé", variant: "Standard", quantity: 1, price: 3000, total: 3000, image: null, storeId: "s1" },
          { id: "i2", name: "Chemise", variant: "Taille : M", sku: "CHM-M", quantity: 1, price: 4000, total: 4000, image: null, storeId: "s1" },
        ],
      }),
    );
    expect(order.items.map((item) => articleDetail(item, I18N.t))).toEqual([null, "Taille : M · Réf. CHM-M"]);
    expect(order.items[0]).toMatchObject({ variant: null, sku: null });
  });
});
