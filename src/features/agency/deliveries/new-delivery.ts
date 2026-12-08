import { DEFAULT_LOCALE } from "@/i18n/locales";
import { agencyText } from "../i18n";
import type { NewDeliveryRequest } from "./api";
import { paymentMethodLabel } from "./payment";

// ============================================================
// A delivery the agency enters itself (`POST agencies/{id}/shipments`,
// StoreAgencyShipmentRequest). The form state, its steps, what each
// step requires and the request it becomes. Amounts are typed and
// posted in FRANCS: the endpoint converts them.
// ============================================================

export type NewDeliveryPriority = "urgent" | "normal" | "low";

export interface NewDeliveryForm {
  vendorName: string;
  itemsCount: string;
  orderTotal: string;
  paymentStatus: "paid" | "pending";
  paymentMethod: string;
  orderNotes: string;
  pickupAddress: string;
  pickupPhone: string;
  deliveryAddress: string;
  deliveryInstructions: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  /** User id of the courier, or `""` to assign later. */
  courierUserId: string;
  priority: NewDeliveryPriority;
  shippingAmount: string;
  deliveryDate: string;
  timeFrom: string;
  timeTo: string;
}

export const EMPTY_NEW_DELIVERY: NewDeliveryForm = {
  vendorName: "",
  itemsCount: "1",
  orderTotal: "",
  paymentStatus: "pending",
  paymentMethod: "cash",
  orderNotes: "",
  pickupAddress: "",
  pickupPhone: "",
  deliveryAddress: "",
  deliveryInstructions: "",
  clientName: "",
  clientPhone: "",
  clientEmail: "",
  courierUserId: "",
  priority: "normal",
  shippingAmount: "",
  deliveryDate: "",
  timeFrom: "",
  timeTo: "",
};

/** Labels: `agency.newDelivery.steps.<id>`. */
export const NEW_DELIVERY_STEPS = [{ id: "parcel" }, { id: "addresses" }, { id: "courier" }, { id: "summary" }] as const;

export type NewDeliveryStepId = (typeof NEW_DELIVERY_STEPS)[number]["id"];
export type NewDeliveryField = keyof NewDeliveryForm;

/** Control id and step of each field; its label is `agency.newDelivery.fields.<field>` (see `newDeliveryFields`). */
export const NEW_DELIVERY_FIELDS: Record<NewDeliveryField, { id: string; step: NewDeliveryStepId }> = {
  vendorName: { id: "delivery-vendor-name", step: "parcel" },
  itemsCount: { id: "delivery-items-count", step: "parcel" },
  orderTotal: { id: "delivery-order-total", step: "parcel" },
  paymentStatus: { id: "delivery-payment-status", step: "parcel" },
  paymentMethod: { id: "delivery-payment-method", step: "parcel" },
  orderNotes: { id: "delivery-order-notes", step: "parcel" },
  pickupAddress: { id: "delivery-pickup-address", step: "addresses" },
  pickupPhone: { id: "delivery-pickup-phone", step: "addresses" },
  deliveryAddress: { id: "delivery-address", step: "addresses" },
  deliveryInstructions: { id: "delivery-instructions", step: "addresses" },
  clientName: { id: "delivery-client-name", step: "addresses" },
  clientPhone: { id: "delivery-client-phone", step: "addresses" },
  clientEmail: { id: "delivery-client-email", step: "addresses" },
  courierUserId: { id: "delivery-courier", step: "courier" },
  priority: { id: "delivery-priority", step: "courier" },
  shippingAmount: { id: "delivery-shipping-amount", step: "courier" },
  deliveryDate: { id: "delivery-date", step: "courier" },
  timeFrom: { id: "delivery-time-from", step: "courier" },
  timeTo: { id: "delivery-time-to", step: "courier" },
};

/** Label, control id and step of each field, in a locale, for the error summary. */
export function newDeliveryFields(locale: string = DEFAULT_LOCALE): Record<NewDeliveryField, { label: string; id: string; step: NewDeliveryStepId }> {
  const t = agencyText(locale);
  return Object.fromEntries(
    Object.entries(NEW_DELIVERY_FIELDS).map(([field, entry]) => [field, { ...entry, label: t(`newDelivery.fields.${field as NewDeliveryField}`) }]),
  ) as Record<NewDeliveryField, { label: string; id: string; step: NewDeliveryStepId }>;
}

/** Fields of the API, as a 422 names them, to the fields of the form. */
export const NEW_DELIVERY_SERVER_FIELD: Record<string, NewDeliveryField> = {
  vendor_name: "vendorName",
  items_count: "itemsCount",
  order_total: "orderTotal",
  payment_status: "paymentStatus",
  payment_method: "paymentMethod",
  order_notes: "orderNotes",
  pickup_address: "pickupAddress",
  pickup_phone: "pickupPhone",
  delivery_address: "deliveryAddress",
  delivery_instructions: "deliveryInstructions",
  client_name: "clientName",
  client_phone: "clientPhone",
  client_email: "clientEmail",
  courier_id: "courierUserId",
  priority: "priority",
  shipping_amount: "shippingAmount",
  delivery_date: "deliveryDate",
  time_slot_from: "timeFrom",
  time_slot_to: "timeTo",
};

/** `DeliveryOrder.priority`: 30 and under is urgent, over 100 is low. */
export const PRIORITY_VALUE: Record<NewDeliveryPriority, number> = { urgent: 20, normal: 100, low: 150 };

export const PAYMENT_METHODS = ["cash", "orange_money", "moov_money", "card"] as const;

export const paymentMethodOptions = (locale: string = DEFAULT_LOCALE): { value: string; label: string }[] =>
  PAYMENT_METHODS.map((value) => ({ value, label: paymentMethodLabel(value, locale) ?? value }));

/** A typed amount or count: digits with spaces, a comma or a dot for decimals. Null when it is not a number. */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[\s  ]/g, "").replace(",", ".");
  if (cleaned === "" || !/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const digits = (phone: string) => phone.replace(/\D/g, "");

/**
 * What stops the form, field by field. With a step, only the fields of that
 * step are checked: a step is left once it is right, the rest waits its turn.
 */
export function validateNewDelivery(form: NewDeliveryForm, step?: NewDeliveryStepId, locale: string = DEFAULT_LOCALE): Partial<Record<NewDeliveryField, string>> {
  const t = agencyText(locale);
  const errors: Partial<Record<NewDeliveryField, string>> = {};
  const required = (field: NewDeliveryField, message: string, max: number) => {
    const value = (form[field] as string).trim();
    if (value === "") errors[field] = message;
    else if (value.length > max) errors[field] = t("newDelivery.errors.maxLength", { max });
  };

  required("vendorName", t("newDelivery.errors.vendorName"), 255);
  const items = parseAmount(form.itemsCount);
  if (items === null || !Number.isInteger(items) || items < 1) errors.itemsCount = t("newDelivery.errors.itemsCount");
  const total = parseAmount(form.orderTotal);
  if (form.orderTotal.trim() === "") errors.orderTotal = t("newDelivery.errors.orderTotal");
  else if (total === null) errors.orderTotal = t("newDelivery.errors.amount");
  if (form.orderNotes.length > 2000) errors.orderNotes = t("newDelivery.errors.max2000");

  required("pickupAddress", t("newDelivery.errors.pickupAddress"), 500);
  if (form.pickupPhone.trim() !== "" && digits(form.pickupPhone).length < 8) errors.pickupPhone = t("newDelivery.errors.phoneShort");
  required("deliveryAddress", t("newDelivery.errors.deliveryAddress"), 500);
  if (form.deliveryInstructions.length > 2000) errors.deliveryInstructions = t("newDelivery.errors.max2000");
  required("clientName", t("newDelivery.errors.clientName"), 255);
  if (form.clientPhone.trim() === "") errors.clientPhone = t("newDelivery.errors.clientPhone");
  else if (digits(form.clientPhone).length < 8) errors.clientPhone = t("newDelivery.errors.phoneShort");
  if (form.clientEmail.trim() !== "" && !EMAIL.test(form.clientEmail.trim())) errors.clientEmail = t("newDelivery.errors.email");

  if (form.shippingAmount.trim() !== "" && parseAmount(form.shippingAmount) === null) errors.shippingAmount = t("newDelivery.errors.amount");
  if (form.timeFrom !== "" && !TIME.test(form.timeFrom)) errors.timeFrom = t("newDelivery.errors.timeFrom");
  if (form.timeTo !== "" && !TIME.test(form.timeTo)) errors.timeTo = t("newDelivery.errors.timeTo");
  if ((form.timeFrom !== "" || form.timeTo !== "") && form.deliveryDate === "") errors.deliveryDate = t("newDelivery.errors.slotNeedsDate");
  if (!errors.timeFrom && !errors.timeTo && form.timeFrom !== "" && form.timeTo !== "" && form.timeTo <= form.timeFrom) {
    errors.timeTo = t("newDelivery.errors.slotOrder");
  }

  if (!step) return errors;
  return Object.fromEntries(Object.entries(errors).filter(([field]) => NEW_DELIVERY_FIELDS[field as NewDeliveryField].step === step));
}

/** The request the form becomes. Call it on a form `validateNewDelivery` accepts. */
export function newDeliveryRequest(form: NewDeliveryForm): NewDeliveryRequest {
  const optional = (value: string) => value.trim() || undefined;
  return {
    vendor_name: form.vendorName.trim(),
    items_count: parseAmount(form.itemsCount) ?? 1,
    order_total: parseAmount(form.orderTotal) ?? 0,
    payment_status: form.paymentStatus,
    payment_method: form.paymentMethod || undefined,
    order_notes: optional(form.orderNotes),
    pickup_address: form.pickupAddress.trim(),
    pickup_phone: optional(form.pickupPhone),
    delivery_address: form.deliveryAddress.trim(),
    delivery_instructions: optional(form.deliveryInstructions),
    client_name: form.clientName.trim(),
    client_phone: form.clientPhone.trim(),
    client_email: optional(form.clientEmail),
    courier_id: form.courierUserId || undefined,
    priority: PRIORITY_VALUE[form.priority],
    shipping_amount: form.shippingAmount.trim() === "" ? undefined : (parseAmount(form.shippingAmount) ?? undefined),
    delivery_date: form.deliveryDate || undefined,
    time_slot_from: form.timeFrom || undefined,
    time_slot_to: form.timeTo || undefined,
  };
}
