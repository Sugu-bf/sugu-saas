import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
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

import { toast } from "sonner";
import { uncertainOutcomeMessage } from "@/lib/http/failure";
import { testTranslator } from "@/tests/intl";
import type { DriverT } from "../i18n";
import { useMissionActions } from "../components/mission-actions";
import { articleDetailOf, collectionOf, parseMission, parseMissionDetail, variantLabel, type MissionDetail } from "../missions/contract";
import { missionCommandLanded } from "../missions/hooks";
import { actionDone } from "../missions/wording";

const t = testTranslator("driver") as unknown as DriverT;

// What `courier/deliveries/{id}` answers (CourierDeliveryService, ../sugu).
function raw(overrides: Record<string, unknown> = {}) {
  return {
    id: "m1",
    order_id: "#SU-2026-000206",
    reference: "SU-2026-000206",
    status: "in_transit",
    stage: "arrived",
    next_actions: ["mark_delivered", "mark_failed"],
    blocked_actions: {},
    pickup: { name: "Boutique Awa", address: "Secteur 16" },
    delivery: { name: "Ousmane Zongo", address: "Secteur 22" },
    client: { name: "Ousmane Zongo", phone: null, address: "Secteur 22", note: null },
    amount: 150000,
    order_total: 1250000,
    order_payment: "cod",
    payment_mode: "cod",
    cash_to_collect: 1250000,
    distance_km: 0,
    duration_min: 0,
    parcel_count: 1,
    assigned_to_me: true,
    accepted_at: "2026-10-12T10:15:00+00:00",
    picked_at: "2026-10-12T10:40:00+00:00",
    delivered_at: null,
    scheduled_at: null,
    updated_at: "2026-10-12T10:50:00+00:00",
    failure: null,
    codMixte: null,
    security_code: "N/A",
    delivery_code_issued: true,
    stops: [
      {
        id: "pickup-1",
        store_id: "store-awa",
        type: "pickup",
        name: "Boutique Awa",
        address: "Secteur 16",
        products: [{ id: "item-1", name: "Chemise", variant: "Taille : M", sku: "CHM-M", quantity: 1, collected: true }],
        pickup_code: null,
        pickup_code_required: true,
        collected_at: "2026-10-12T10:40:00+00:00",
        is_completed: true,
      },
      { id: "delivery-main", type: "delivery", name: "Ousmane Zongo", address: "Secteur 22", products: [], is_completed: false },
    ],
    canonical_timeline: [],
    positions: { pickup: null, dropoff: null },
    ...overrides,
  };
}

const detail = (overrides: Record<string, unknown> = {}) => parseMissionDetail(raw(overrides));

describe("what a mission says is paid (UAT-013)", () => {
  it("is still to collect before the delivery", () => {
    expect(collectionOf(detail(), t).label).toBe("À encaisser (COD)");
  });

  it.each([
    ["delivered", { stage: "delivered", status: "delivered" }],
    ["dated", { delivered_at: "2026-10-12T11:00:00+00:00" }],
    ["paid", { payment_status: "paid" }],
  ])("is collected once %s, never « à encaisser » again", (_label, overrides) => {
    const mission = parseMission(raw(overrides));
    expect(collectionOf(mission, t)).toEqual({ amount: 1250000, label: "Encaissé (COD)" });
  });
});

describe("the variant of an article (UAT-015)", () => {
  it("is read with its reference, and « Standard » says nothing", () => {
    const product = detail().pickups[0].products[0];
    expect(product).toMatchObject({ variant: "Taille : M", sku: "CHM-M" });
    expect(articleDetailOf(product, t)).toBe("Taille : M · Réf. CHM-M");
    expect(variantLabel("Standard")).toBeNull();
    expect(variantLabel(" standard ")).toBeNull();
    expect(variantLabel("")).toBeNull();
    expect(articleDetailOf({ variant: null, sku: null }, t)).toBeNull();
  });

  it("parses an older payload without variant or reference", () => {
    const mission = detail({ stops: [{ id: "p", store_id: "s", type: "pickup", name: "B", address: null, products: [{ id: "i", name: "Pagne", quantity: 1, collected: false }], pickup_code_required: true, is_completed: false }] });
    expect(mission.pickups[0].products[0]).toMatchObject({ variant: null, sku: null });
  });
});

describe("whether a command shows on the mission read again", () => {
  const mission = (overrides: Record<string, unknown>): MissionDetail => detail(overrides);

  it.each([
    [{ type: "mark_delivered", id: "m1", code: "X" } as const, { stage: "delivered" }, true],
    [{ type: "mark_delivered", id: "m1", code: "X" } as const, { stage: "arrived" }, false],
    [{ type: "mark_arrived", id: "m1" } as const, { stage: "delivered" }, true],
    [{ type: "start_transit", id: "m1" } as const, { stage: "collected" }, false],
    [{ type: "accept", id: "m1" } as const, { accepted_at: null }, false],
    [{ type: "confirm_collection", id: "m1", productId: "item-1", pickupCode: "P" } as const, {}, true],
    [{ type: "signal_delay", id: "m1", reason: "" } as const, { stage: "delivered" }, false],
  ])("%o on %o: %s", (command, overrides, expected) => {
    expect(missionCommandLanded(command, mission(overrides))).toBe(expected);
  });
});

// UAT-012: the delivery code accepted, the courier told « connexion impossible ».
describe("a delivery that got no answer", () => {
  let reads = 0;

  function stubApi(stageAfter: string) {
    reads = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const path = String(input);
        if (init?.method === "POST" && path === "/api/proxy/courier/deliveries/m1/mark-delivered") throw new TypeError("Failed to fetch");
        if ((init?.method ?? "GET") === "GET" && path === "/api/proxy/courier/deliveries/m1") {
          reads++;
          return Response.json({ data: raw({ stage: stageAfter, status: stageAfter }) });
        }
        throw new Error(`unexpected request: ${init?.method} ${path}`);
      }),
    );
  }

  function Harness({ mission }: { mission: MissionDetail }) {
    const actions = useMissionActions(mission);
    return (
      <>
        <button type="button" onClick={() => actions.perform("mark_delivered")}>
          Livrer
        </button>
        {actions.dialogs}
      </>
    );
  }

  async function deliver() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Harness mission={detail()} />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Livrer" }));
    await userEvent.type(await screen.findByLabelText(/Code de livraison/), "DLV48291", { delay: null });
    await userEvent.click(screen.getByRole("button", { name: "Valider la livraison" }));
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(toast.success).mockClear();
  });

  it("is a success when the mission read again is delivered: the form is gone", async () => {
    stubApi("delivered");
    await deliver();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(actionDone("mark_delivered", t)));
    await waitFor(() => expect(screen.queryByLabelText(/Code de livraison/)).toBeNull());
    expect(reads).toBeGreaterThan(0);
  });

  it("says it may have been done, never that it failed, when the mission does not show it", async () => {
    stubApi("arrived");
    await deliver();
    expect(await screen.findByText(uncertainOutcomeMessage(), {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.queryByText(/Connexion impossible/)).toBeNull();
  }, 10_000);
});
