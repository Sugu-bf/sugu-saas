import { z } from "zod";
import { asCents, centsToFrancs, type MoneyFrancs } from "@/design-system";

// ============================================================
// Cash on delivery handed by the couriers to the agency —
// contract with `agencies/{id}/cod-remittances*` (Laravel:
// CodRemittanceController, CodRemittanceService::toApiArray).
//
// Units: `total_amount` and `outstanding_amount` are CENTIMES,
// converted to francs here, once.
//
// The agency verifies a remittance (`pending`) or disputes it
// (`pending` or `verified`); Feredia settles it. The status is kept
// as sent: a code added later is shown as unknown, never as another.
// ============================================================

/** `CodRemittanceService::STATUS_*`, in the order of the chain. */
export const COD_REMITTANCE_STATUSES = ["pending", "verified", "settled", "disputed"] as const;

const text = z
  .string()
  .nullish()
  .catch(null)
  .transform((value) => value?.trim() || null);
const id = z.union([z.string().min(1), z.number()]).transform(String);
const centimes = z.coerce.number().catch(0);
const count = z.coerce.number().int().nonnegative().catch(0);

/** A day as the database answers it (`2026-12-01` or `2026-12-01 00:00:00`): the day alone. */
const day = text.transform((value) => (value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : value));

const rawRemittanceSchema = z.object({
  id,
  reference: text,
  status: z.string().catch(""),
  items_count: count,
  total_amount: centimes,
  period_start: day,
  period_end: day,
  processed_at: text,
  courier_id: id.nullish().catch(null),
  // Sent by the backend since UAT 2026-11; absent on an older one.
  courier_name: z.string().nullish().catch(null),
});

export interface CodRemittance {
  id: string;
  reference: string | null;
  /** Raw status: see `COD_REMITTANCE_STATUSES`. */
  status: string;
  /** Collections the remittance covers. */
  itemsCount: number;
  amountFrancs: MoneyFrancs;
  /** First day of the collections; null when not recorded. */
  periodStart: string | null;
  /** Last day: the day the agency verified it, once it did. */
  periodEnd: string | null;
  /** When Feredia settled it. */
  settledAt: string | null;
  /** User id of the courier who handed the cash. */
  courierUserId: string | null;
  /** Name of that courier, when the backend sends it. */
  courierName: string | null;
  /** The agency confirms it received the cash. */
  canVerify: boolean;
  /** The agency reports that the cash is missing or short. */
  canDispute: boolean;
}

const francs = (value: number): MoneyFrancs => centsToFrancs(asCents(Number.isFinite(value) ? value : 0));

export function parseCodRemittance(raw: unknown): CodRemittance {
  const remittance = rawRemittanceSchema.parse(raw);
  return {
    id: remittance.id,
    reference: remittance.reference,
    status: remittance.status,
    itemsCount: remittance.items_count,
    amountFrancs: francs(remittance.total_amount),
    periodStart: remittance.period_start,
    periodEnd: remittance.period_end,
    settledAt: remittance.processed_at,
    courierUserId: remittance.courier_id ?? null,
    courierName: remittance.courier_name ?? null,
    // The same guards as CodRemittanceService::verify() and ::dispute(): the server still decides.
    canVerify: remittance.status === "pending" && remittance.items_count > 0,
    canDispute: remittance.status === "pending" || remittance.status === "verified",
  };
}

const rawPageSchema = z.object({
  data: z.object({
    outstanding_amount: centimes,
    remittances: z.array(z.unknown()).catch([]),
  }),
  meta: z
    .object({ current_page: z.coerce.number().catch(1), per_page: z.coerce.number().catch(20), total: z.coerce.number().catch(0) })
    .partial()
    .nullish(),
});

export interface CodRemittancePage {
  /** Cash the agency's couriers collected and Feredia has not settled yet. */
  outstandingFrancs: MoneyFrancs;
  rows: CodRemittance[];
  page: number;
  pageSize: number;
  total: number;
}

/** The whole answer (`{ success, data, meta }`): the pagination is beside `data`. */
export function parseCodRemittancePage(raw: unknown, requested: { page: number; pageSize: number }): CodRemittancePage {
  const page = rawPageSchema.parse(raw);
  const rows = page.data.remittances.map(parseCodRemittance);
  return {
    outstandingFrancs: francs(page.data.outstanding_amount),
    rows,
    page: page.meta?.current_page ?? requested.page,
    pageSize: page.meta?.per_page ?? requested.pageSize,
    total: page.meta?.total ?? rows.length,
  };
}
