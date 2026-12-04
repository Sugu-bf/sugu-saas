"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query";
import { useAgencyId } from "../session";
import { once } from "../single-flight";
import { disputeCodRemittance, fetchCodRemittances, verifyCodRemittance, type CodRemittanceQuery } from "./api";

export function useCodRemittances(query: CodRemittanceQuery) {
  const agencyId = useAgencyId();
  return useQuery({
    queryKey: queryKeys.agency.codRemittances(agencyId ?? "", { ...query }),
    queryFn: () => fetchCodRemittances(agencyId!, query),
    enabled: Boolean(agencyId),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

export type CodRemittanceAction = { type: "verify"; id: string } | { type: "dispute"; id: string; reason: string };

/**
 * Verifies or disputes a remittance. Every agency screen is refetched once
 * the server has answered, on success as on refusal: a refusal often means
 * the remittance moved meanwhile (settled, disputed by someone else).
 */
export function useCodRemittanceAction() {
  const agencyId = useAgencyId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: CodRemittanceAction) =>
      once(["cod remittance", agencyId, action], () =>
        action.type === "verify" ? verifyCodRemittance(agencyId!, action.id) : disputeCodRemittance(agencyId!, action.id, action.reason),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.agency.all }),
  });
}
