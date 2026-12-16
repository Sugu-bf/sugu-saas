"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { changeLanded } from "@/lib/http/outcome";
import { queryKeys } from "@/lib/query";
import { useAgencyId } from "../session";
import { once } from "../single-flight";
import {
  acceptDelivery,
  addDeliveryNote,
  assignDeliveries,
  assignDelivery,
  changeDeliveriesStatus,
  changeDeliveryPrice,
  changeDeliveryStatus,
  createDelivery,
  fetchDeliveries,
  fetchDelivery,
  refuseDelivery,
  resetDeliveryCode,
  returnDeliveryToVendor,
  searchShops,
  type DeliveryListQuery,
  type NewDeliveryRequest,
} from "./api";
import type { DeliveryDetail } from "./contract";
import { SHOP_SEARCH_MIN_LENGTH } from "./shops";

// ── Reads ───────────────────────────────────────────────────

export function useDeliveries(query: DeliveryListQuery, options: { enabled?: boolean } = {}) {
  const agencyId = useAgencyId();
  return useQuery({
    queryKey: queryKeys.agency.shipmentList(agencyId ?? "", { ...query }),
    queryFn: () => fetchDeliveries(agencyId!, query),
    enabled: Boolean(agencyId) && (options.enabled ?? true),
    staleTime: 30_000,
    // A new page, sort or filter keeps the current rows visible while it loads.
    placeholderData: keepPreviousData,
  });
}

export function useDelivery(id: string) {
  const agencyId = useAgencyId();
  return useQuery({
    queryKey: queryKeys.agency.shipment(agencyId ?? "", id),
    queryFn: () => fetchDelivery(agencyId!, id),
    enabled: Boolean(agencyId) && Boolean(id),
    staleTime: 15_000,
  });
}

/**
 * Shops of the marketplace whose name holds what is being typed, asked once
 * typing has paused. Nothing is asked under two characters.
 */
export function useShopSuggestions(typed: string) {
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(typed.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const asked = search.length >= SHOP_SEARCH_MIN_LENGTH;
  const shops = useQuery({
    queryKey: [...queryKeys.agency.portal(), "shops", search],
    queryFn: ({ signal }) => searchShops(search, signal),
    enabled: asked,
    staleTime: 60_000,
  });
  // The answer to what is typed now, never to what was typed before.
  return asked && search === typed.trim() ? (shops.data ?? []) : [];
}

// ── Mutations ───────────────────────────────────────────────

/**
 * What the agency does to a delivery. Nothing is assumed about the result:
 * every agency screen (lists, pages, dashboard) is refetched once the server
 * has answered, on success as on refusal — a refusal often means the delivery
 * moved meanwhile.
 */
export type DeliveryAction =
  | { type: "accept"; id: string }
  | { type: "refuse"; id: string; reason: string }
  | { type: "assign"; id: string; courierUserId: string }
  | { type: "status"; id: string; status: string; memo?: string; code?: string }
  | { type: "price"; id: string; francs: number }
  | { type: "note"; id: string; memo: string }
  | { type: "reset_code"; id: string }
  | { type: "return_to_vendor"; id: string; reason?: string };

function run(agencyId: string, action: DeliveryAction): Promise<unknown> {
  switch (action.type) {
    case "accept":
      return acceptDelivery(agencyId, action.id);
    case "refuse":
      return refuseDelivery(agencyId, action.id, action.reason);
    case "assign":
      return assignDelivery(agencyId, action.id, action.courierUserId);
    case "status":
      return changeDeliveryStatus(agencyId, action.id, action.status, action.memo, action.code);
    case "price":
      return changeDeliveryPrice(agencyId, action.id, action.francs);
    case "note":
      return addDeliveryNote(agencyId, action.id, action.memo);
    case "reset_code":
      return resetDeliveryCode(agencyId, action.id);
    case "return_to_vendor":
      return returnDeliveryToVendor(agencyId, action.id, action.reason);
  }
}

function useRefreshAgency() {
  const queryClient = useQueryClient();
  // The old screens of the workspace (earnings, statistics) read the same data under other keys.
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.agency.all });
}

/**
 * Whether a change shows on the delivery as read again. Used when the change
 * got no answer (timeout, network): the server may have done it all the same
 * (UAT-010, an assignment done while the dialog said it failed). Only what the
 * delivery proves counts; anything else stays unknown.
 */
export function deliveryActionLanded(action: DeliveryAction, delivery: Pick<DeliveryDetail, "status" | "awaitingDecision" | "courier" | "feeFrancs">): boolean {
  switch (action.type) {
    case "assign":
      return delivery.courier?.userId === action.courierUserId;
    case "status":
      return delivery.status === action.status;
    case "accept":
      return !delivery.awaitingDecision && delivery.status !== "canceled";
    case "price":
      return delivery.feeFrancs === action.francs;
    default:
      return false;
  }
}

/** Reads the delivery again, from the server, and says whether the change is on it. */
export function useCheckDeliveryAction() {
  const agencyId = useAgencyId();
  const queryClient = useQueryClient();
  return async (action: DeliveryAction): Promise<boolean> => {
    if (!agencyId) return false;
    return changeLanded(
      () => queryClient.fetchQuery({ queryKey: queryKeys.agency.shipment(agencyId, action.id), queryFn: () => fetchDelivery(agencyId, action.id), staleTime: 0 }),
      (delivery) => deliveryActionLanded(action, delivery),
    );
  };
}

export function useDeliveryAction() {
  const agencyId = useAgencyId();
  const refresh = useRefreshAgency();
  return useMutation({
    mutationFn: (action: DeliveryAction) => once(["delivery", agencyId, action], () => run(agencyId!, action)),
    onSettled: refresh,
  });
}

export type BulkDeliveryAction =
  | { type: "assign"; ids: string[]; courierUserId: string }
  | { type: "status"; ids: string[]; status: string };

export function useBulkDeliveryAction() {
  const agencyId = useAgencyId();
  const refresh = useRefreshAgency();
  return useMutation({
    mutationFn: (action: BulkDeliveryAction) =>
      once(["deliveries", agencyId, action], () =>
        action.type === "assign" ? assignDeliveries(agencyId!, action.ids, action.courierUserId) : changeDeliveriesStatus(agencyId!, action.ids, action.status),
      ),
    onSettled: refresh,
  });
}

export function useCreateDelivery() {
  const agencyId = useAgencyId();
  const refresh = useRefreshAgency();
  return useMutation({
    // The one that mattered most: two clicks on « Créer la course » created two deliveries.
    mutationFn: (request: NewDeliveryRequest) => once(["new delivery", agencyId, request], () => createDelivery(agencyId!, request)),
    onSuccess: refresh,
  });
}
