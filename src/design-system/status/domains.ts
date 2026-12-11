import {
  AlertTriangle,
  Archive,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Ban,
  Banknote,
  CheckCircle2,
  CircleAlert,
  CircleDashed,
  CalendarClock,
  CircleDot,
  CircleSlash,
  Clock,
  Coffee,
  Crown,
  Equal,
  EyeOff,
  FileSearch,
  Globe,
  Heart,
  Hourglass,
  Inbox,
  Loader,
  MapPin,
  MessageSquareWarning,
  Moon,
  Package,
  PackageCheck,
  PackageOpen,
  PackageX,
  PencilLine,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Truck,
  Undo2,
  UserCheck,
  UserPlus,
  UserX,
  XCircle,
} from "@/components/icons";
import { defineStatusRegistry } from "./registry";

/* ============================================================
   Codes mirror the backend enums in ../sugu (source noted on each
   registry). Three separate axes are kept apart on purpose:
   order lifecycle, payment, logistics. An order can be `shipped`
   while its payment is still `cod_pending`.

   Labels and descriptions are not here: they live in the `status`
   namespace (messages/<locale>/status.json, `<domain>.<code>.label`).
   ============================================================ */

/** `App\Enums\Orders\OrderStatus` */
export const orderStatus = defineStatusRegistry({
  domain: "order",
  statuses: {
    pending: { tone: "warning", icon: Clock },
    awaiting_payment: { tone: "warning", icon: Hourglass },
    confirmed: { tone: "info", icon: CheckCircle2 },
    processing: { tone: "info", icon: PackageOpen },
    packed: { tone: "info", icon: Package },
    shipped: { tone: "info", icon: Truck },
    delivered: { tone: "success", icon: PackageCheck },
    canceled: { tone: "neutral", icon: Ban },
    returned: { tone: "warning", icon: Undo2 },
    failed: { tone: "danger", icon: AlertTriangle },
  },
  // British spelling used by some projections (OrderTimelineProjection).
  aliases: { cancelled: "canceled" },
});

/** `App\Enums\Payments\PaymentStatus` — one payment transaction. */
export const paymentStatus = defineStatusRegistry({
  domain: "payment",
  statuses: {
    pending: { tone: "warning", icon: Clock },
    authorized: { tone: "info", icon: ShieldCheck },
    captured: { tone: "success", icon: CheckCircle2 },
    failed: { tone: "danger", icon: XCircle },
    canceled: { tone: "neutral", icon: Ban },
    partially_refunded: { tone: "warning", icon: Undo2 },
    refunded: { tone: "neutral", icon: Undo2 },
  },
  aliases: { cancelled: "canceled" },
});

/**
 * `paymentStatusCode` of a seller order
 * (`SellerOrderService::resolvePaymentStatusCode`): the payment situation of
 * the whole order, COD included. Distinct from a transaction status.
 */
export const orderPaymentStatus = defineStatusRegistry({
  domain: "order-payment",
  statuses: {
    paid: { tone: "success", icon: CheckCircle2 },
    partial: {
      tone: "warning",
      icon: CircleDashed,
    },
    cod_pending: {
      tone: "info",
      icon: Banknote,
    },
    pending: { tone: "warning", icon: Clock },
    hold: { tone: "warning", icon: ShieldAlert },
    refunded: { tone: "neutral", icon: Undo2 },
    failed: { tone: "danger", icon: XCircle },
  },
});

/**
 * `App\Enums\Shipments\ShipmentStatus` — shared by agency and courier.
 * Aliases are the courier projection of `CourierDeliveryService::mapStatus`.
 */
export const deliveryStatus = defineStatusRegistry({
  domain: "delivery",
  statuses: {
    pending: { tone: "warning", icon: Clock },
    awaiting_fee_payment: {
      tone: "warning",
      icon: Hourglass,
    },
    assigned: { tone: "info", icon: UserCheck },
    picked_up: { tone: "info", icon: Package },
    in_transit: { tone: "info", icon: Truck },
    arrived: { tone: "info", icon: MapPin },
    delivery_failed: { tone: "danger", icon: PackageX },
    delivered: { tone: "success", icon: PackageCheck },
    returning: { tone: "danger", icon: Undo2 },
    returned: { tone: "neutral", icon: Undo2 },
    canceled: { tone: "neutral", icon: Ban },
  },
  aliases: {
    to_accept: "pending",
    pickup: "assigned",
    en_route: "in_transit",
    failed: "delivery_failed",
    cancelled: "canceled",
  },
});

/**
 * The same shipment as the AGENCY works on it: what it has to do next.
 * `to_accept` is not a status of the enum: it is a request the agency has
 * not decided on yet (`awaiting_decision` in the agency endpoints).
 */
export const agencyDeliveryStatus = defineStatusRegistry({
  domain: "agency-delivery",
  statuses: {
    to_accept: { tone: "warning", icon: Inbox },
    pending: { tone: "warning", icon: UserPlus },
    awaiting_fee_payment: {
      tone: "warning",
      icon: Hourglass,
    },
    assigned: { tone: "warning", icon: Package },
    picked_up: { tone: "info", icon: PackageCheck },
    in_transit: { tone: "info", icon: Truck },
    arrived: { tone: "info", icon: MapPin },
    delivery_failed: { tone: "danger", icon: CircleAlert },
    delivered: { tone: "success", icon: CheckCircle2 },
    returning: { tone: "danger", icon: Undo2 },
    returned: { tone: "neutral", icon: Undo2 },
    canceled: { tone: "neutral", icon: Ban },
  },
  aliases: { cancelled: "canceled" },
});

/**
 * The same shipment as the COURIER works on it
 * (`CourierDeliveryService::stageOf`): « assigned » alone does not tell a
 * mission to accept from a parcel to collect or a parcel collected.
 * `available` is a mission of the agency nobody carries yet.
 */
export const courierMissionStatus = defineStatusRegistry({
  domain: "courier-mission",
  statuses: {
    available: { tone: "success", icon: CircleDot },
    to_accept: { tone: "warning", icon: Inbox },
    awaiting_fee_payment: {
      tone: "warning",
      icon: Hourglass,
    },
    to_collect: { tone: "warning", icon: Package },
    collected: { tone: "info", icon: PackageCheck },
    in_transit: { tone: "info", icon: Truck },
    arrived: { tone: "warning", icon: MapPin },
    delivered: { tone: "success", icon: CheckCircle2 },
    failed: { tone: "danger", icon: CircleAlert },
    returning: { tone: "danger", icon: Undo2 },
    returned: { tone: "neutral", icon: Undo2 },
    canceled: { tone: "neutral", icon: Ban },
  },
  // The history answers the raw status of the shipment.
  aliases: { delivery_failed: "failed", cancelled: "canceled" },
});

/**
 * Whether the money of a delivery is in, in the short words of a delivery
 * list: `Order::paymentSituation()` (paid … failed).
 *
 * `unpaid` is not one of its answers: it is the raw `OrderPaymentStatus` of
 * an order, which a backend older than V3.1 answers as it is. It does not
 * say whether the amount is collected at the door, so it is worded plainly.
 */
export const deliveryPaymentStatus = defineStatusRegistry({
  domain: "delivery-payment",
  statuses: {
    paid: { tone: "success", icon: Banknote },
    partial: { tone: "warning", icon: CircleDashed },
    cod_pending: { tone: "warning", icon: Banknote },
    pending: { tone: "warning", icon: Clock },
    unpaid: { tone: "warning", icon: Clock },
    hold: { tone: "warning", icon: ShieldAlert },
    refunded: { tone: "neutral", icon: Undo2 },
    failed: { tone: "danger", icon: XCircle },
  },
});

/**
 * A courier's cash handed to the agency (`CodRemittanceService::STATUS_*`):
 * the agency verifies or disputes it, Feredia settles it.
 */
export const codRemittanceStatus = defineStatusRegistry({
  domain: "cod-remittance",
  statuses: {
    pending: { tone: "warning", icon: Clock },
    verified: { tone: "info", icon: CheckCircle2 },
    settled: { tone: "success", icon: Banknote },
    disputed: { tone: "danger", icon: MessageSquareWarning },
  },
});

/** `App\Enums\Products\ProductStatus` (integer-backed: 0–6). */
export const productStatus = defineStatusRegistry({
  domain: "product",
  statuses: {
    draft: { tone: "neutral", icon: PencilLine },
    submitted: { tone: "warning", icon: Clock },
    active: { tone: "success", icon: Globe },
    rejected: { tone: "danger", icon: XCircle },
    archived: { tone: "neutral", icon: Archive },
    changes_requested: { tone: "warning", icon: MessageSquareWarning },
    suspended: { tone: "danger", icon: Ban },
    unpublished: { tone: "neutral", icon: EyeOff },
  },
  aliases: {
    "0": "draft",
    "1": "submitted",
    "2": "active",
    "3": "rejected",
    "4": "archived",
    "5": "changes_requested",
    "6": "suspended",
    "7": "unpublished",
  },
});

/** Stock level derived by the backend (`in_stock` / `low_stock` / `out_of_stock`). Not a product status. */
export const stockStatus = defineStatusRegistry({
  domain: "stock",
  statuses: {
    in_stock: { tone: "success", icon: CheckCircle2 },
    low_stock: { tone: "warning", icon: AlertTriangle },
    out_of_stock: { tone: "danger", icon: PackageX },
  },
});

/** `App\Enums\Payouts\PayoutStatus` — labels and tones follow the enum's own `label()` / `color()`. */
export const payoutStatus = defineStatusRegistry({
  domain: "payout",
  statuses: {
    pending: { tone: "warning", icon: Clock },
    approved: { tone: "info", icon: ShieldCheck },
    processing: { tone: "info", icon: Loader },
    paid: { tone: "success", icon: CheckCircle2 },
    failed: { tone: "danger", icon: AlertTriangle },
    rejected: { tone: "danger", icon: XCircle },
    canceled: { tone: "neutral", icon: Ban },
  },
  aliases: { cancelled: "canceled" },
});

/**
 * A payout method (`StorePayoutSetting`), as `features/finance/contract.ts`
 * reads it from `is_payable` and `status`. Only `verified` can receive a
 * withdrawal, and only an operator makes a method so: the portal never
 * turns one into it.
 */
export const payoutMethodStatus = defineStatusRegistry({
  domain: "payout-method",
  statuses: {
    pending: { tone: "warning", icon: FileSearch },
    verified: { tone: "success", icon: ShieldCheck },
    paused: { tone: "neutral", icon: CircleDashed },
    disabled: { tone: "danger", icon: Ban },
  },
});

/** `App\Enums\KycDocumentStatus` (integer-backed: 0–2) — one uploaded document. */
export const kycDocumentStatus = defineStatusRegistry({
  domain: "kyc-document",
  statuses: {
    pending: { tone: "warning", icon: FileSearch },
    approved: { tone: "success", icon: CheckCircle2 },
    rejected: { tone: "danger", icon: XCircle },
  },
  aliases: { "0": "pending", "1": "approved", "2": "rejected" },
});

/** `App\Enums\VerificationRequestStatus` (integer-backed: 0–3) — the KYC request as a whole. */
export const kycRequestStatus = defineStatusRegistry({
  domain: "kyc-request",
  statuses: {
    pending: { tone: "warning", icon: FileSearch },
    approved: { tone: "success", icon: ShieldCheck },
    rejected: { tone: "danger", icon: XCircle },
    needs_more_info: { tone: "info", icon: MessageSquareWarning },
  },
  aliases: { "0": "pending", "1": "approved", "2": "rejected", "3": "needs_more_info" },
});

/** `App\Enums\Delivery\CourierStatus` (integer-backed: 1–4) — the courier account. */
export const courierStatus = defineStatusRegistry({
  domain: "courier",
  statuses: {
    active: { tone: "success", icon: UserCheck },
    suspended: { tone: "danger", icon: Ban },
    inactive: { tone: "neutral", icon: UserX },
    pending_kyc: { tone: "warning", icon: FileSearch },
  },
  aliases: { "1": "active", "2": "suspended", "3": "inactive", "4": "pending_kyc" },
});

/**
 * What a courier is doing, as `AgencyCourierOverviewService` reads it from
 * his account, his verification and the shipments he carries.
 */
export const courierActivity = defineStatusRegistry({
  domain: "courier-activity",
  statuses: {
    on_delivery: { tone: "info", icon: Truck },
    available: { tone: "success", icon: CheckCircle2 },
    paused: { tone: "neutral", icon: Coffee },
    to_verify: { tone: "warning", icon: CircleAlert },
    suspended: { tone: "danger", icon: Ban },
  },
});

/** `App\Domain\SuguBox\Enums\InboundStatus` — stock received at the warehouse. */
export const suguBoxInboundStatus = defineStatusRegistry({
  domain: "sugu-box-inbound",
  statuses: {
    pending: { tone: "warning", icon: Clock },
    in_progress: { tone: "info", icon: ScanLine },
    completed: { tone: "success", icon: PackageCheck },
    cancelled: { tone: "neutral", icon: Ban },
  },
});

/** `App\Domain\SuguBox\Enums\OutboundStatus` — order prepared by the warehouse. */
export const suguBoxOutboundStatus = defineStatusRegistry({
  domain: "sugu-box-outbound",
  statuses: {
    pending: { tone: "warning", icon: Clock },
    picking: { tone: "info", icon: ScanLine },
    packed: { tone: "success", icon: Package },
    shipped: { tone: "info", icon: Truck },
    cancelled: { tone: "neutral", icon: Ban },
  },
});

/** `App\Domain\SuguBox\Enums\MovementType` — why a quantity changed in a bin of the warehouse. */
export const suguBoxMovementType = defineStatusRegistry({
  domain: "sugu-box-movement",
  statuses: {
    inbound: { tone: "success", icon: ArrowDownToLine },
    outbound: { tone: "danger", icon: ArrowUpFromLine },
    transfer: { tone: "warning", icon: ArrowLeftRight },
    adjustment: { tone: "neutral", icon: Equal },
  },
});

/** `App\Domain\SuguBox\Enums\ListingStatus` */
export const suguBoxListingStatus = defineStatusRegistry({
  domain: "sugu-box-listing",
  statuses: {
    draft: { tone: "neutral", icon: PencilLine },
    published: { tone: "success", icon: Globe },
    unpublished: { tone: "neutral", icon: EyeOff },
    out_of_stock: { tone: "danger", icon: PackageX },
  },
});

/**
 * `App\Services\Sellers\Insights\StoreCustomerDirectory::SEGMENTS`: where a
 * customer of a store stands, one segment each. The rules are the server's.
 */
export const customerSegment = defineStatusRegistry({
  domain: "customer-segment",
  statuses: {
    vip: { tone: "warning", icon: Crown },
    loyal: { tone: "success", icon: Heart },
    new: { tone: "info", icon: Sparkles },
    active: { tone: "success", icon: CircleDot },
    inactive: { tone: "neutral", icon: Moon },
    prospect: { tone: "neutral", icon: UserPlus },
  },
});

/** Computed state of a coupon or a promotion: `Coupon::getStatusAttribute`, `Promotion::getStatusAttribute`. */
export const discountStatus = defineStatusRegistry({
  domain: "discount",
  statuses: {
    active: { tone: "success", icon: CheckCircle2 },
    scheduled: { tone: "info", icon: CalendarClock },
    expired: { tone: "neutral", icon: Clock },
    disabled: { tone: "neutral", icon: CircleSlash },
    exhausted: { tone: "warning", icon: Ban },
  },
});

/** `App\Domain\GroupBuying\Enums\GroupBuyStatus` — the life of a group buy; labels are the backend's own. */
export const groupBuyStatus = defineStatusRegistry({
  domain: "group-buy",
  statuses: {
    open: { tone: "info", icon: Hourglass },
    confirming: { tone: "warning", icon: Clock },
    locked: { tone: "success", icon: CheckCircle2 },
    failed: { tone: "neutral", icon: CircleSlash },
    finished: { tone: "neutral", icon: Archive },
    cancelled: { tone: "neutral", icon: Ban },
  },
});

/**
 * `App\Enums\Support\TicketStatus`, as a seller reads it. How the support
 * team handles a ticket inside (waiting on a colleague, escalated) is one
 * state for the seller: it is being worked on. Resolved and closed are two:
 * a resolved ticket still takes a reply, a closed one takes nothing.
 */
export const ticketStatus = defineStatusRegistry({
  domain: "ticket",
  statuses: {
    open: { tone: "warning", icon: CircleDot },
    pending_customer: { tone: "warning", icon: MessageSquareWarning },
    pending_internal: { tone: "info", icon: Loader },
    escalated: { tone: "info", icon: Loader },
    resolved: { tone: "success", icon: CheckCircle2 },
    closed: { tone: "neutral", icon: Archive },
  },
});

/* ── SUGU Lanaya (Lot 1) — mirrors App\Domain\Lanaya\Enums ───────────
   Account, identity and application are separate axes on purpose: an
   admitted Lanabaga can be active without any badge (ACC-002). */

/** `App\Domain\Lanaya\Enums\ApplicationStatus` */
export const lanayaApplicationStatus = defineStatusRegistry({
  domain: "lanayaApplication",
  statuses: {
    draft: { tone: "neutral", icon: PencilLine },
    submitted: { tone: "info", icon: Inbox },
    in_review: { tone: "info", icon: FileSearch },
    info_requested: { tone: "warning", icon: MessageSquareWarning },
    approved: { tone: "success", icon: CheckCircle2 },
    rejected: { tone: "danger", icon: XCircle },
    withdrawn: { tone: "neutral", icon: Undo2 },
  },
});

/** `App\Domain\Lanaya\Enums\AccountStatus` */
export const lanayaAccountStatus = defineStatusRegistry({
  domain: "lanayaAccount",
  statuses: {
    none: { tone: "neutral", icon: CircleDashed },
    active: { tone: "success", icon: UserCheck },
    suspended: { tone: "danger", icon: Ban },
    closed: { tone: "neutral", icon: CircleSlash },
  },
});

/** `App\Domain\Lanaya\Enums\IdentityStatus` */
export const lanayaIdentityStatus = defineStatusRegistry({
  domain: "lanayaIdentity",
  statuses: {
    none: { tone: "neutral", icon: CircleDashed },
    pending: { tone: "warning", icon: Hourglass },
    verified: { tone: "success", icon: ShieldCheck },
    rejected: { tone: "danger", icon: ShieldAlert },
    expired: { tone: "danger", icon: CalendarClock },
  },
});

/** `App\Domain\Lanaya\Enums\DocumentReviewStatus` */
export const lanayaDocumentStatus = defineStatusRegistry({
  domain: "lanayaDocument",
  statuses: {
    pending: { tone: "warning", icon: Hourglass },
    approved: { tone: "success", icon: CheckCircle2 },
    rejected: { tone: "danger", icon: XCircle },
    superseded: { tone: "neutral", icon: Archive },
  },
});

/** `App\Domain\Lanaya\Enums\ReferenceStatus` */
export const lanayaReferenceStatus = defineStatusRegistry({
  domain: "lanayaReference",
  statuses: {
    pending: { tone: "neutral", icon: CircleDashed },
    contacted: { tone: "info", icon: Clock },
    validated: { tone: "success", icon: CheckCircle2 },
    no_answer: { tone: "warning", icon: CircleAlert },
    rejected: { tone: "danger", icon: XCircle },
  },
});

/** `App\Domain\Lanaya\Enums\AgreementStatus` */
export const lanayaAgreementStatus = defineStatusRegistry({
  domain: "lanayaAgreement",
  statuses: {
    recorded: { tone: "warning", icon: Hourglass },
    valid: { tone: "success", icon: ShieldCheck },
    rejected: { tone: "danger", icon: XCircle },
    terminated: { tone: "neutral", icon: Archive },
  },
});

/** `App\Domain\Lanaya\Enums\LeadStatus` */
export const lanayaLeadStatus = defineStatusRegistry({
  domain: "lanayaLead",
  statuses: {
    prospect: { tone: "info", icon: Sparkles },
    contacted: { tone: "warning", icon: Clock },
    invited: { tone: "info", icon: Inbox },
    no_response: { tone: "neutral", icon: Moon },
    registered: { tone: "success", icon: UserCheck },
    lost: { tone: "neutral", icon: UserX },
  },
});

/** `App\Domain\Lanaya\Enums\InvitationStatus` */
export const lanayaInvitationStatus = defineStatusRegistry({
  domain: "lanayaInvitation",
  statuses: {
    open: { tone: "info", icon: Hourglass },
    accepted: { tone: "success", icon: CheckCircle2 },
    declined: { tone: "neutral", icon: XCircle },
    revoked: { tone: "neutral", icon: CircleSlash },
    expired: { tone: "warning", icon: CalendarClock },
  },
});

/** `App\Domain\Lanaya\Enums\AssignmentStatus` (DEC-30). */
export const lanayaAssignmentStatus = defineStatusRegistry({
  domain: "lanayaAssignment",
  statuses: {
    proposed: { tone: "warning", icon: Hourglass },
    active: { tone: "success", icon: CheckCircle2 },
    declined: { tone: "neutral", icon: XCircle },
    cancelled: { tone: "neutral", icon: CircleSlash },
    ended: { tone: "neutral", icon: Archive },
  },
});

/** `App\Domain\Lanaya\Enums\AttributionStatus` (DEC-31). */
export const lanayaAttributionStatus = defineStatusRegistry({
  domain: "lanayaAttribution",
  statuses: {
    active: { tone: "success", icon: CheckCircle2 },
    removed: { tone: "neutral", icon: CircleSlash },
    replaced: { tone: "info", icon: Archive },
  },
});

export const statusRegistries = {
  order: orderStatus,
  payment: paymentStatus,
  orderPayment: orderPaymentStatus,
  delivery: deliveryStatus,
  agencyDelivery: agencyDeliveryStatus,
  courierMission: courierMissionStatus,
  deliveryPayment: deliveryPaymentStatus,
  codRemittance: codRemittanceStatus,
  product: productStatus,
  stock: stockStatus,
  payout: payoutStatus,
  payoutMethod: payoutMethodStatus,
  kycDocument: kycDocumentStatus,
  kycRequest: kycRequestStatus,
  courier: courierStatus,
  courierActivity,
  suguBoxInbound: suguBoxInboundStatus,
  suguBoxOutbound: suguBoxOutboundStatus,
  suguBoxListing: suguBoxListingStatus,
  suguBoxMovement: suguBoxMovementType,
  customerSegment,
  discount: discountStatus,
  groupBuy: groupBuyStatus,
  ticket: ticketStatus,
  lanayaApplication: lanayaApplicationStatus,
  lanayaAccount: lanayaAccountStatus,
  lanayaIdentity: lanayaIdentityStatus,
  lanayaDocument: lanayaDocumentStatus,
  lanayaReference: lanayaReferenceStatus,
  lanayaAgreement: lanayaAgreementStatus,
  lanayaLead: lanayaLeadStatus,
  lanayaInvitation: lanayaInvitationStatus,
  lanayaAssignment: lanayaAssignmentStatus,
  lanayaAttribution: lanayaAttributionStatus,
} as const;

export type StatusDomain = keyof typeof statusRegistries;
