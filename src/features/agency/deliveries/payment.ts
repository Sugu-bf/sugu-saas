import { asFrancs, type MoneyFrancs } from "@/design-system";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { agencyText } from "../i18n";
import type { DeliveryRow } from "./contract";

// Called as `codes.map(paymentWords)` too: the index Array.map passes is not a locale.
const textOf = (locale: unknown) => agencyText(typeof locale === "string" ? locale : DEFAULT_LOCALE);

// What a delivery says about money, as the agency reads it. Only what the
// backend states is turned into amounts: for COD Mixte the two fees and
// whether each is paid; for the rest, the price of the delivery, the value
// of the goods and the payment status of the order. No "amount to collect"
// is computed where the backend does not say who pays what.

export interface CodMixteSummary {
  lines: { label: string; francs: MoneyFrancs; paid: boolean }[];
  totalFrancs: MoneyFrancs;
  paidFrancs: MoneyFrancs;
  /** What the courier still has to collect from the customer. */
  dueFrancs: MoneyFrancs;
}

export function codMixteSummaryOf(delivery: Pick<DeliveryRow, "codMixte">, locale: string = DEFAULT_LOCALE): CodMixteSummary | null {
  const cod = delivery.codMixte;
  if (!cod) return null;
  const t = textOf(locale);
  const lines = [
    { label: t("payment.codLines.deliveryFee"), francs: cod.deliveryFeeFrancs, paid: cod.deliveryFeePaid },
    { label: t("payment.codLines.products"), francs: cod.productFeeFrancs, paid: cod.productFeePaid },
  ];
  const sum = (entries: typeof lines) => asFrancs(entries.reduce((total, line) => total + line.francs, 0));
  return {
    lines,
    totalFrancs: sum(lines),
    paidFrancs: sum(lines.filter((line) => line.paid)),
    dueFrancs: sum(lines.filter((line) => !line.paid)),
  };
}

/** The payment of an order as a printed slip says it: a few words in a sentence, where a screen shows a badge. */
const PAYMENT_WORDS = ["paid", "partial", "cod_pending", "pending", "unpaid", "hold", "refunded", "failed"] as const;

/** `code` is what `paymentCodeOf` answers. An unknown one is not guessed. */
export function paymentWords(code: string | null, locale: unknown = DEFAULT_LOCALE): string {
  const t = textOf(locale);
  const known = (PAYMENT_WORDS as readonly string[]).includes(code ?? "") ? (code as (typeof PAYMENT_WORDS)[number]) : null;
  return known ? t(`payment.words.${known}`) : t("payment.words.unknown");
}

/** `payment_method` as the order stores it. An unknown one is shown as it is. */
const METHOD_LABEL = {
  cash: "cash",
  cod: "cod",
  mobile_money: "mobileMoney",
  orange_money: "orangeMoney",
  moov_money: "moovMoney",
  wave: "wave",
  card: "card",
  bank_transfer: "bankTransfer",
  wallet: "wallet",
} as const;

export function paymentMethodLabel(method: string | null, locale: string = DEFAULT_LOCALE): string | null {
  if (!method) return null;
  const key = METHOD_LABEL[method.toLowerCase() as keyof typeof METHOD_LABEL];
  return key ? textOf(locale)(`payment.methods.${key}`) : method;
}

/** `DeliveryOrder.priority`: 30 and under is urgent, over 100 is low (« Urgente », « Normale », « Basse »). */
export function priorityLabel(priority: number, locale: unknown = DEFAULT_LOCALE): string {
  const t = textOf(locale);
  if (priority <= 30) return t("payment.priority.urgent");
  return priority > 100 ? t("payment.priority.low") : t("payment.priority.normal");
}
