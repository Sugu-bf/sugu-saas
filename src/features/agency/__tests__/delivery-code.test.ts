import { describe, expect, it, vi } from "vitest";

// The dialog reaches the HTTP client through its hooks; isolate from env validation.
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

import { deliveryCodeOf, statusActionOf, statusActionsFor } from "../components/delivery-actions";

describe("« Marquer comme remise » sur le code du client", () => {
  it("asks the code the customer received, and only for that change", () => {
    expect(statusActionOf("delivered", "fr")?.withCode).toBe(true);
    expect(statusActionOf("in_transit", "fr")?.withCode).toBeFalsy();
    expect(statusActionOf("delivery_failed", "fr")?.withCode).toBeFalsy();
    expect(statusActionOf("delivery_failed", "fr")?.withReason).toBe(true);
  });

  it("asks no code for a delivery the agency entered itself: it confirms on its own word (D30)", () => {
    expect(statusActionOf("delivered", "fr", true)?.withCode).toBeFalsy();
    expect(statusActionOf("delivered", "fr", false)?.withCode).toBe(true);
  });

  it("still offers it when the server allows it", () => {
    expect(statusActionsFor({ nextStatuses: ["delivered", "delivery_failed"] }, "fr").map((entry) => entry.status)).toEqual(["delivered", "delivery_failed"]);
  });

  it("sends the code as the server compares it: capitals, no spaces", () => {
    expect(deliveryCodeOf(" abcd 1234 ")).toBe("ABCD1234");
    expect(deliveryCodeOf("K7QZ0042")).toBe("K7QZ0042");
    expect(deliveryCodeOf("   ")).toBe("");
  });
});
