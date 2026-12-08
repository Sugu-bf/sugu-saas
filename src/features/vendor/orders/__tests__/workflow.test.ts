import { describe, expect, it } from "vitest";
import { parseOrderDetail, type OrderActions } from "../contract";
import { testTranslator } from "@/tests/intl";
import type { OrdersT } from "../i18n";
import { orderGuidance as guidanceOf, primaryTransition, secondaryTransitions, transitions } from "../workflow";
import { detailPayload } from "./fixtures";

const T = testTranslator("vendorOrders") as unknown as OrdersT;
const TRANSITIONS = transitions(T);
const orderGuidance = (order: Parameters<typeof guidanceOf>[0]) => guidanceOf(order, T);

const NONE: OrderActions = { confirm: false, cancel: false, requestDelivery: false, markShipped: false, markDelivered: false, confirmReturn: false };
const order = (overrides: Record<string, unknown>) => parseOrderDetail(detailPayload(overrides));

describe("main button", () => {
  it("is the confirmation on a pending order", () => {
    expect(primaryTransition(order({ actions: { ...NONE, confirm: true, cancel: true } }))).toBe("confirm");
  });

  it("is the delivery request on a confirmed order without shipment, shipping stays available", () => {
    const confirmed = order({ statusCode: "confirmed", actions: { ...NONE, cancel: true, requestDelivery: true, markShipped: true } });
    expect(primaryTransition(confirmed)).toBe("requestDelivery");
    expect(secondaryTransitions(confirmed)).toEqual(["markShipped"]);
  });

  it("is the shipping once a shipment exists", () => {
    const withShipment = order({
      statusCode: "confirmed",
      actions: { ...NONE, cancel: true, requestDelivery: true, markShipped: true },
      delivery: { method: "shipping", address: null, partner: { id: "21", name: "Faso Express" }, shipmentStatus: "pending", courier: null, note: null },
    });
    expect(primaryTransition(withShipment)).toBe("markShipped");
  });

  it("is absent when the server allows no forward step", () => {
    const shipped = order({ statusCode: "shipped", actions: { ...NONE, cancel: true } });
    expect(primaryTransition(shipped)).toBeNull();
    expect(secondaryTransitions(shipped)).toEqual([]);
  });

  it("is the confirmation of a returned parcel when the server asks for it", () => {
    const returning = order({ statusCode: "shipped", actions: { ...NONE, confirmReturn: true } });
    expect(primaryTransition(returning)).toBe("confirmReturn");
    expect(orderGuidance(returning)?.title).toBe("Colis refusé, en retour vers votre boutique");
  });

  it("never proposes cancelling as the main step", () => {
    expect(primaryTransition(order({ actions: { ...NONE, cancel: true } }))).toBeNull();
  });
});

describe("wording of the transitions", () => {
  it("names what the endpoint does: confirming is not preparing", () => {
    expect(TRANSITIONS.confirm.label).toBe("Confirmer la commande");
    expect(TRANSITIONS.confirm.consequence).toContain("Confirmée");
    expect(TRANSITIONS.requestDelivery.consequence).toContain("En préparation");
    expect(TRANSITIONS.markShipped.consequence).toContain("Expédiée");
    expect(TRANSITIONS.markDelivered.consequence).toContain("Livrée");
    expect(TRANSITIONS.cancel.tone).toBe("danger");
  });
});

describe("guidance", () => {
  it("asks for the confirmation of a pending order", () => {
    expect(orderGuidance(order({}))?.title).toContain("confirmation");
  });

  it("explains that a shipped marketplace order is closed by the customer's code", () => {
    const guidance = orderGuidance(order({ statusCode: "shipped", actions: { ...NONE, cancel: true } }));
    expect(guidance?.body).toContain("code de livraison");
  });

  it("names the unpaid fees of a shipped COD Mixte order", () => {
    const guidance = orderGuidance(
      order({
        statusCode: "shipped",
        actions: { ...NONE, cancel: true },
        cod_mixte: { isCodMixte: true, currentStep: "awaiting_product_payment", deliveryFeePaid: true, productFeePaid: false },
      }),
    );
    expect(guidance?.tone).toBe("warning");
    expect(guidance?.body).toContain("le produit");
    expect(guidance?.body).not.toContain("frais de livraison et");
  });

  it("says nothing on a closed order", () => {
    expect(orderGuidance(order({ statusCode: "delivered", actions: NONE }))).toBeNull();
    expect(orderGuidance(order({ statusCode: "canceled", actions: NONE }))).toBeNull();
  });
});
