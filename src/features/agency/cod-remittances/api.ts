import { api } from "@/lib/http/client";
import { parseCodRemittancePage, type CodRemittancePage } from "./contract";

// ============================================================
// Cash remittances of the agency's couriers — HTTP calls. Every
// call goes through the BFF; Laravel lets the owner or the manager
// of the agency only (403 otherwise).
// ============================================================

export const COD_REMITTANCE_PAGE_SIZE = 20;

export interface CodRemittanceQuery {
  /** One of `COD_REMITTANCE_STATUSES`; every status when empty. */
  status?: string;
  page: number;
}

const remittances = (agencyId: string) => `agencies/${encodeURIComponent(agencyId)}/cod-remittances`;
const remittance = (agencyId: string, id: string) => `${remittances(agencyId)}/${encodeURIComponent(id)}`;

export async function fetchCodRemittances(agencyId: string, query: CodRemittanceQuery): Promise<CodRemittancePage> {
  const response = await api.get<unknown>(remittances(agencyId), {
    params: { status: query.status || undefined, page: query.page, per_page: COD_REMITTANCE_PAGE_SIZE },
  });
  return parseCodRemittancePage(response, { page: query.page, pageSize: COD_REMITTANCE_PAGE_SIZE });
}

/** The agency confirms its courier handed it the cash. */
export async function verifyCodRemittance(agencyId: string, id: string): Promise<void> {
  await api.post(`${remittance(agencyId, id)}/verify`);
}

/** The agency reports cash missing or short. The reason is required (500 characters at most). */
export async function disputeCodRemittance(agencyId: string, id: string, reason: string): Promise<void> {
  await api.post(`${remittance(agencyId, id)}/dispute`, { reason: reason.trim() });
}
