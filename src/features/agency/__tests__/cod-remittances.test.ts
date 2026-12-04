import { describe, expect, it } from "vitest";
import { codRemittanceStatus } from "@/design-system";
import { COD_REMITTANCE_STATUSES, parseCodRemittance, parseCodRemittancePage } from "../cod-remittances/contract";

// Payloads as CodRemittanceController answers them (CodRemittanceService::toApiArray). Amounts in centimes.
const raw = (overrides: Record<string, unknown> = {}) => ({
  id: "01JREMIT0001",
  reference: "CR-20261201-AB12CD34",
  status: "pending",
  items_count: 3,
  total_amount: 4500000,
  period_start: "2026-12-01",
  period_end: null,
  processed_at: null,
  courier_id: "user-1",
  delivery_partner_id: "agency-1",
  ...overrides,
});

describe("cash remittances of the couriers", () => {
  it("reads a remittance in francs, with the courier's user id", () => {
    expect(parseCodRemittance(raw())).toMatchObject({
      id: "01JREMIT0001",
      reference: "CR-20261201-AB12CD34",
      status: "pending",
      itemsCount: 3,
      amountFrancs: 45000,
      periodStart: "2026-12-01",
      periodEnd: null,
      courierUserId: "user-1",
    });
  });

  it("keeps the day of a period answered with an hour", () => {
    expect(parseCodRemittance(raw({ period_end: "2026-12-03 00:00:00" })).periodEnd).toBe("2026-12-03");
  });

  it.each([
    ["pending", true, true],
    ["verified", false, true],
    ["settled", false, false],
    ["disputed", false, false],
  ])("%s: verify %s, dispute %s", (status, canVerify, canDispute) => {
    expect(parseCodRemittance(raw({ status }))).toMatchObject({ canVerify, canDispute });
  });

  it("offers no verification of an empty remittance, which the server refuses", () => {
    expect(parseCodRemittance(raw({ items_count: 0 })).canVerify).toBe(false);
  });

  it("reads the page with its pagination beside the data", () => {
    const page = parseCodRemittancePage(
      { success: true, data: { outstanding_amount: 9000000, remittances: [raw(), raw({ id: "2", status: "settled" })] }, meta: { current_page: 2, last_page: 3, per_page: 20, total: 42 } },
      { page: 2, pageSize: 20 },
    );
    expect(page).toMatchObject({ outstandingFrancs: 90000, page: 2, pageSize: 20, total: 42 });
    expect(page.rows.map((row) => row.status)).toEqual(["pending", "settled"]);
  });

  it("words every status, and shows a new one as unknown", () => {
    for (const status of COD_REMITTANCE_STATUSES) expect(codRemittanceStatus.resolve(status).known).toBe(true);
    expect(codRemittanceStatus.resolve("written_off").known).toBe(false);
    expect(parseCodRemittance(raw({ status: "written_off" }))).toMatchObject({ canVerify: false, canDispute: false });
  });
});
