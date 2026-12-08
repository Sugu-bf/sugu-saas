/**
 * Maps the backend `paymentStatusCode` (a STATUS signal, not an error) to a
 * user-facing label (in the page language) + a tone the UI can turn into a badge color.
 *
 * The backend (`SellerOrderService::resolvePaymentStatusCode`, B1 acheteur
 * parity) emits a closed set: `paid`, `partial`, `cod_pending`, `refunded`,
 * `failed`, `hold`, `pending`. `cod_pending` is the Trou n°2 code meaning
 * "cash on delivery, nothing prepaid" — it must NOT read as a generic
 * "payment pending". The raw code is never shown to the user.
 *
 * Distinct from `mapSuguErrorMessage` (which maps HTTP error messages).
 */

import { runtimeLocale } from "@/lib/i18n/runtime";
import { shellLibText } from "@/lib/i18n/shell-text";

export type PaymentStatusTone = "neutral" | "warning" | "success" | "danger";

export interface PaymentStatusDisplay {
  label: string;
  tone: PaymentStatusTone;
}

const PAYMENT_STATUS_TONE: Record<string, PaymentStatusTone> = {
  cod_pending: "warning",
  paid: "success",
  partial: "warning",
  pending: "warning",
  refunded: "neutral",
  failed: "danger",
  hold: "neutral",
};

/**
 * @param code - backend `paymentStatusCode`, possibly null/undefined.
 * @returns label + tone. Empty `label` means "render no badge" (null code).
 *          Unknown codes degrade to a safe generic label, never the raw code.
 */
export function mapPaymentStatusCode(
  code: string | null | undefined,
  locale: string = runtimeLocale(),
): PaymentStatusDisplay {
  if (!code) return { label: "", tone: "neutral" };
  const t = shellLibText(locale);
  const tone = Object.hasOwn(PAYMENT_STATUS_TONE, code) ? PAYMENT_STATUS_TONE[code] : undefined;
  if (!tone) return { label: t("paymentStatus.pending"), tone: "neutral" };
  return { label: t(`paymentStatus.${code}` as "paymentStatus.pending"), tone };
}
