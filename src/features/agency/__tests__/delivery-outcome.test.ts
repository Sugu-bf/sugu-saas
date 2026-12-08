import { describe, expect, it, vi } from "vitest";

// The hooks reach the HTTP client; isolate from env validation.
vi.mock("@/lib/env", () => ({
  env: {
    NEXT_PUBLIC_API_BASE_URL: "https://api.test/api/v1",
    NEXT_PUBLIC_APP_NAME: "Feredia",
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    NEXT_PUBLIC_MARKETPLACE_URL: "https://sugu.pro",
    NEXT_PUBLIC_ENABLE_MSW: false,
    NEXT_PUBLIC_REVERB_APP_KEY: "k",
    NEXT_PUBLIC_REVERB_HOST: "localhost",
    NEXT_PUBLIC_REVERB_PORT: 8080,
    NEXT_PUBLIC_REVERB_SCHEME: "https",
  },
}));

import { deliveryActionLanded } from "../deliveries/hooks";

type Delivery = Parameters<typeof deliveryActionLanded>[1];

function delivery(overrides: Partial<Delivery> = {}): Delivery {
  return { status: "accepted", awaitingDecision: false, courier: null, feeFrancs: 1500 as Delivery["feeFrancs"], ...overrides };
}

const courier = (userId: string) => ({ id: "p1", userId, name: "Issa", phone: null, vehicleType: null, rating: null, employeeId: null, vehiclePlate: null, totalDeliveries: null, successRate: null, ratingCount: null });

// UAT-010: the courier was assigned while the dialog said the assignment had failed.
describe("whether an agency change shows on the delivery read again", () => {
  it("an assignment, once the delivery is given to that courier", () => {
    const assign = { type: "assign", id: "d1", courierUserId: "u7" } as const;
    expect(deliveryActionLanded(assign, delivery({ courier: courier("u7"), status: "assigned" }))).toBe(true);
    expect(deliveryActionLanded(assign, delivery({ courier: courier("u8"), status: "assigned" }))).toBe(false);
    expect(deliveryActionLanded(assign, delivery())).toBe(false);
  });

  it("a status, a price and an acceptance", () => {
    expect(deliveryActionLanded({ type: "status", id: "d1", status: "in_transit" }, delivery({ status: "in_transit" }))).toBe(true);
    expect(deliveryActionLanded({ type: "status", id: "d1", status: "in_transit" }, delivery())).toBe(false);
    expect(deliveryActionLanded({ type: "price", id: "d1", francs: 2000 }, delivery({ feeFrancs: 2000 as Delivery["feeFrancs"] }))).toBe(true);
    expect(deliveryActionLanded({ type: "accept", id: "d1" }, delivery())).toBe(true);
    expect(deliveryActionLanded({ type: "accept", id: "d1" }, delivery({ awaitingDecision: true }))).toBe(false);
  });

  it("never a change the delivery cannot prove", () => {
    expect(deliveryActionLanded({ type: "note", id: "d1", memo: "x" }, delivery())).toBe(false);
    expect(deliveryActionLanded({ type: "reset_code", id: "d1" }, delivery())).toBe(false);
  });
});
