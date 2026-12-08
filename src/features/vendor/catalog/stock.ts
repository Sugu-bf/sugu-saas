import type { InventoryRow, InventoryVariant } from "./contract";
import type { CatalogT } from "./i18n";

// Rules of a stock adjustment, checked before the request. The server
// checks them again and has the last word.

export type StockOperation = "add" | "remove";

export type AdjustmentReasonKey = "restock" | "customerReturn" | "inventoryCount" | "damaged" | "offlineSale";

/** Reasons offered to the seller; sent as `reason` to the backend. `label` is a key of `vendorCatalog.stock.reasons`. */
export const ADJUSTMENT_REASONS: { value: string; label: AdjustmentReasonKey; operation: StockOperation }[] = [
  { value: "restock", label: "restock", operation: "add" },
  { value: "customer_return", label: "customerReturn", operation: "add" },
  { value: "inventory_count", label: "inventoryCount", operation: "add" },
  { value: "damaged", label: "damaged", operation: "remove" },
  { value: "offline_sale", label: "offlineSale", operation: "remove" },
  { value: "inventory_count", label: "inventoryCount", operation: "remove" },
];

export const MAX_ADJUSTMENT = 100_000;

/** The variants whose stock can be adjusted, default one first. Empty on an older backend. */
export function adjustableVariants(row: InventoryRow): InventoryVariant[] {
  return [...(row.variants ?? [])].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

/** Label of a variant in the selector: its name, else its SKU, else what it is. */
export function variantLabel(variant: InventoryVariant, t: CatalogT): string {
  return variant.title ?? variant.sku ?? t("stock.singleVariant");
}

export interface AdjustmentDraft {
  operation: StockOperation;
  /** Raw text of the quantity field. */
  quantity: string;
  /** Current stock of what is adjusted. */
  currentStock: number;
}

export interface AdjustmentCheck {
  /** Signed quantity to send, when the draft is valid. */
  delta: number | null;
  /** Stock after the adjustment, when the draft is valid. */
  resultingStock: number | null;
  error: string | null;
}

/** Checks a draft; the error is worded in the language of `t`. */
export function checkAdjustment({ operation, quantity, currentStock }: AdjustmentDraft, t: CatalogT): AdjustmentCheck {
  const invalid = (error: string): AdjustmentCheck => ({ delta: null, resultingStock: null, error });
  const text = quantity.trim();

  if (text === "") return invalid(t("stock.errors.required"));
  if (!/^\d+$/.test(text)) return invalid(t("stock.errors.integer"));

  const units = Number(text);
  if (units === 0) return invalid(t("stock.errors.min"));
  if (units > MAX_ADJUSTMENT) return invalid(t("stock.errors.max", { max: MAX_ADJUSTMENT }));
  if (operation === "remove" && units > currentStock) {
    return invalid(t("stock.errors.aboveStock", { stock: currentStock }));
  }

  const delta = operation === "add" ? units : -units;
  return { delta, resultingStock: currentStock + delta, error: null };
}
