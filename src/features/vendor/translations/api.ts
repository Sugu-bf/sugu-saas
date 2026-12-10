import { api } from "@/lib/http/client";
import {
  parseOverviewPage,
  parseProductTranslations,
  type OverviewPage,
  type OverviewState,
  type ProductTranslations,
  type ProposedField,
  type TranslationSettings,
} from "./contract";

// ============================================================
// Product translations, seller side — HTTP calls (through the BFF).
// Every write answers the whole screen again (`data`): the page shows
// that answer, nothing is assumed locally.
// ============================================================

export const OVERVIEW_PAGE_SIZE = 20;

const productPath = (id: string) => `sellers/products/${encodeURIComponent(id)}`;

/**
 * The translations of a product, per target language. Opening the screen
 * marks the machine translations as seen on the server (`new` is still true
 * in this answer).
 */
export async function fetchProductTranslations(id: string): Promise<ProductTranslations> {
  const response = await api.get<{ data: unknown }>(`${productPath(id)}/translations`);
  return parseProductTranslations(response.data);
}

/** Sends corrections for review. Answers the screen; buyers see nothing until Sugu approves them. */
export async function proposeTranslations(
  id: string,
  locale: string,
  fields: ProposedField[],
): Promise<ProductTranslations> {
  const response = await api.put<{ data: unknown }>(
    `${productPath(id)}/translations/${encodeURIComponent(locale)}`,
    { fields },
  );
  return parseProductTranslations(response.data);
}

/** Drops the human versions and proposals of a language; the machine translation is made again. */
export async function resetTranslations(id: string, locale: string): Promise<ProductTranslations> {
  const response = await api.post<{ data: unknown }>(
    `${productPath(id)}/translations/${encodeURIComponent(locale)}/reset`,
  );
  return parseProductTranslations(response.data);
}

export async function updateTranslationSettings(
  id: string,
  settings: TranslationSettings,
): Promise<ProductTranslations> {
  const body: Record<string, unknown> = {};
  if (settings.sourceLocale !== undefined) body.source_locale = settings.sourceLocale;
  if (settings.optOut !== undefined) body.translation_opt_out = settings.optOut;
  const response = await api.patch<{ data: unknown }>(
    `${productPath(id)}/translation-settings`,
    body,
  );
  return parseProductTranslations(response.data);
}

export interface OverviewFilters {
  locale?: string;
  state?: OverviewState;
  search?: string;
}

export interface OverviewQuery extends OverviewFilters {
  page: number;
  perPage?: number;
  /** Only this product (product page status card). */
  productId?: string;
}

export async function fetchTranslationOverview(query: OverviewQuery): Promise<OverviewPage> {
  const response = await api.get<unknown>("sellers/translations", {
    params: {
      locale: query.locale || undefined,
      state: query.state || undefined,
      search: query.search?.trim() || undefined,
      "ids[]": query.productId || undefined,
      page: query.page,
      per_page: query.perPage ?? OVERVIEW_PAGE_SIZE,
    },
  });
  return parseOverviewPage(response);
}
