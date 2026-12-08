/** Devises de test, au format de GET /api/v1/currencies (docs/CURRENCIES.md du backend). */
import type { DisplayCurrency } from "@/i18n/currency";

export const XOF: DisplayCurrency = {
  code: "XOF",
  name: "Franc CFA (UEMOA)",
  symbol: "F CFA",
  decimals: 0,
  rate: 1,
  fixed: true,
  updated_at: null,
};
export const EUR: DisplayCurrency = {
  code: "EUR",
  name: "Euro",
  symbol: "€",
  decimals: 2,
  rate: 0.00152449,
  fixed: true,
  updated_at: null,
};
export const USD: DisplayCurrency = {
  code: "USD",
  name: "Dollar américain",
  symbol: "$",
  decimals: 2,
  rate: 0.00178,
  fixed: false,
  updated_at: "2026-12-08T06:00:00Z",
};
export const NGN: DisplayCurrency = {
  code: "NGN",
  name: "Naira",
  symbol: "₦",
  decimals: 0,
  rate: 2.6,
  fixed: false,
  updated_at: "2026-12-08T06:00:00Z",
};

export const TEST_CURRENCIES = [XOF, NGN, EUR, USD];
