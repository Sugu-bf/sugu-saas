"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query";
import {
  fetchProductTranslations,
  fetchTranslationOverview,
  proposeTranslations,
  resetTranslations,
  updateTranslationSettings,
  type OverviewQuery,
} from "./api";
import type {
  OverviewRow,
  ProductTranslations,
  ProposedField,
  TranslationSettings,
} from "./contract";

// ── Reads ───────────────────────────────────────────────────

export function useProductTranslations(id: string) {
  return useQuery({
    queryKey: queryKeys.vendor.productTranslations(id),
    queryFn: () => fetchProductTranslations(id),
    staleTime: 15_000,
    enabled: Boolean(id),
  });
}

export function useTranslationOverview(query: OverviewQuery) {
  return useQuery({
    queryKey: queryKeys.vendor.translations({ ...query }),
    queryFn: () => fetchTranslationOverview(query),
    staleTime: 30_000,
    // A new page or filter keeps the current rows visible while it loads.
    placeholderData: keepPreviousData,
  });
}

/**
 * Where the translations of one product stand, for its page. Read from the
 * overview (filtered by product id) and not from the product screen: opening
 * that screen marks the machine translations as seen, which only the seller
 * opening it should do. Null when the product is not found in the answer.
 */
export function useProductTranslationStatus(product: {
  id: string;
  sku: string | null;
  name: string;
}) {
  return useQuery({
    queryKey: queryKeys.vendor.translations({ product: product.id }),
    queryFn: () => fetchTranslationOverview({ productId: product.id, page: 1, perPage: 1 }),
    select: (page): OverviewRow | null => page.rows.find((row) => row.id === product.id) ?? null,
    staleTime: 30_000,
  });
}

// ── Writes ──────────────────────────────────────────────────

/**
 * Every write answers the whole screen: it replaces what is shown (no
 * optimistic change), and the overview is read again.
 */
function useApplyAnswer(id: string) {
  const queryClient = useQueryClient();
  return async (data: ProductTranslations) => {
    queryClient.setQueryData(queryKeys.vendor.productTranslations(id), data);
    await queryClient.invalidateQueries({ queryKey: [...queryKeys.vendor.all, "translations"] });
  };
}

export function useProposeTranslations(id: string) {
  const apply = useApplyAnswer(id);
  return useMutation({
    mutationFn: ({ locale, fields }: { locale: string; fields: ProposedField[] }) =>
      proposeTranslations(id, locale, fields),
    onSuccess: apply,
  });
}

export function useResetTranslations(id: string) {
  const apply = useApplyAnswer(id);
  return useMutation({
    mutationFn: (locale: string) => resetTranslations(id, locale),
    onSuccess: apply,
  });
}

export function useUpdateTranslationSettings(id: string) {
  const apply = useApplyAnswer(id);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: TranslationSettings) => updateTranslationSettings(id, settings),
    onSuccess: async (data) => {
      await apply(data);
      // The product page and form show the language of origin too.
      await queryClient.invalidateQueries({ queryKey: queryKeys.vendor.productDetail(id) });
    },
  });
}
