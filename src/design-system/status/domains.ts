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
} from "lucide-react";
import { defineStatusRegistry } from "./registry";

/* ============================================================
   Codes mirror the backend enums in ../sugu (source noted on each
   registry). Three separate axes are kept apart on purpose:
   order lifecycle, payment, logistics. An order can be `shipped`
   while its payment is still `cod_pending`.
   ============================================================ */

/** `App\Enums\Orders\OrderStatus` */
export const orderStatus = defineStatusRegistry({
  domain: "order",
  statuses: {
    pending: { label: "En attente", tone: "warning", icon: Clock, description: "Commande reçue, à confirmer." },
    awaiting_payment: { label: "Paiement attendu", tone: "warning", icon: Hourglass },
    confirmed: { label: "Confirmée", tone: "info", icon: CheckCircle2 },
    processing: { label: "En préparation", tone: "info", icon: PackageOpen },
    packed: { label: "Emballée", tone: "info", icon: Package },
    shipped: { label: "Expédiée", tone: "info", icon: Truck },
    delivered: { label: "Livrée", tone: "success", icon: PackageCheck },
    canceled: { label: "Annulée", tone: "neutral", icon: Ban },
    returned: { label: "Retournée", tone: "warning", icon: Undo2 },
    failed: { label: "Échouée", tone: "danger", icon: AlertTriangle },
  },
  // British spelling used by some projections (OrderTimelineProjection).
  aliases: { cancelled: "canceled" },
});

/** `App\Enums\Payments\PaymentStatus` — one payment transaction. */
export const paymentStatus = defineStatusRegistry({
  domain: "payment",
  statuses: {
    pending: { label: "En attente", tone: "warning", icon: Clock, description: "Créé, pas encore encaissé." },
    authorized: { label: "Autorisé", tone: "info", icon: ShieldCheck, description: "Autorisé, pas encore capturé." },
    captured: { label: "Encaissé", tone: "success", icon: CheckCircle2 },
    failed: { label: "Échoué", tone: "danger", icon: XCircle },
    canceled: { label: "Annulé", tone: "neutral", icon: Ban },
    partially_refunded: { label: "Remboursé en partie", tone: "warning", icon: Undo2 },
    refunded: { label: "Remboursé", tone: "neutral", icon: Undo2 },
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
    paid: { label: "Payée", tone: "success", icon: CheckCircle2 },
    partial: {
      label: "Payée en partie",
      tone: "warning",
      icon: CircleDashed,
      description: "COD Mixte : un seul des deux frais est réglé.",
    },
    cod_pending: {
      label: "Paiement à la livraison",
      tone: "info",
      icon: Banknote,
      description: "Montant à collecter à la remise du colis.",
    },
    pending: { label: "Paiement attendu", tone: "warning", icon: Clock },
    hold: { label: "En vérification", tone: "warning", icon: ShieldAlert },
    refunded: { label: "Remboursée", tone: "neutral", icon: Undo2 },
    failed: { label: "Paiement échoué", tone: "danger", icon: XCircle },
  },
});

/**
 * `App\Enums\Shipments\ShipmentStatus` — shared by agency and courier.
 * Aliases are the courier projection of `CourierDeliveryService::mapStatus`.
 */
export const deliveryStatus = defineStatusRegistry({
  domain: "delivery",
  statuses: {
    pending: { label: "À prendre en charge", tone: "warning", icon: Clock, description: "Aucun coursier n'a encore accepté la livraison." },
    awaiting_fee_payment: {
      label: "Frais de livraison attendus",
      tone: "warning",
      icon: Hourglass,
      description: "COD Mixte : le client doit régler les frais de livraison.",
    },
    assigned: { label: "Ramassage à faire", tone: "info", icon: UserCheck, description: "Un coursier est assigné." },
    picked_up: { label: "Colis collecté", tone: "info", icon: Package },
    in_transit: { label: "En route", tone: "info", icon: Truck },
    arrived: { label: "Arrivé chez le client", tone: "info", icon: MapPin },
    delivery_failed: { label: "Échec de livraison", tone: "danger", icon: PackageX },
    delivered: { label: "Livrée", tone: "success", icon: PackageCheck },
    returning: { label: "Retour vers le vendeur", tone: "danger", icon: Undo2, description: "Colis refusé : il repart vers la boutique." },
    returned: { label: "Retourné au vendeur", tone: "neutral", icon: Undo2, description: "Le vendeur a confirmé la réception du colis retourné." },
    canceled: { label: "Annulée", tone: "neutral", icon: Ban, description: "La commande a été annulée : plus rien n'est à livrer." },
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
    to_accept: { label: "À accepter", tone: "warning", icon: Inbox, description: "Demande reçue : à accepter ou à refuser." },
    pending: { label: "À assigner", tone: "warning", icon: UserPlus, description: "Aucun livreur n'est encore assigné." },
    awaiting_fee_payment: {
      label: "Frais attendus",
      tone: "warning",
      icon: Hourglass,
      description: "COD Mixte : le client doit régler les frais de livraison.",
    },
    assigned: { label: "À ramasser", tone: "warning", icon: Package, description: "Le livreur doit collecter le colis." },
    picked_up: { label: "Colis collecté", tone: "info", icon: PackageCheck },
    in_transit: { label: "En livraison", tone: "info", icon: Truck },
    arrived: { label: "Chez le client", tone: "info", icon: MapPin },
    delivery_failed: { label: "Échec", tone: "danger", icon: CircleAlert, description: "La tentative de livraison a échoué." },
    delivered: { label: "Livrée", tone: "success", icon: CheckCircle2 },
    returning: { label: "Retour vers le vendeur", tone: "danger", icon: Undo2, description: "Colis refusé : il repart vers la boutique." },
    returned: { label: "Retourné au vendeur", tone: "neutral", icon: Undo2, description: "Le vendeur a confirmé la réception du colis retourné." },
    canceled: { label: "Annulée", tone: "neutral", icon: Ban, description: "La commande a été annulée : plus rien n'est à livrer." },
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
    available: { label: "Disponible", tone: "success", icon: CircleDot, description: "Libre dans votre agence : à accepter pour la prendre." },
    to_accept: { label: "À accepter", tone: "warning", icon: Inbox, description: "Votre agence vous l'a confiée : à accepter ou à refuser." },
    awaiting_fee_payment: {
      label: "Frais attendus",
      tone: "warning",
      icon: Hourglass,
      description: "COD Mixte : le client doit régler les frais de livraison.",
    },
    to_collect: { label: "À collecter", tone: "warning", icon: Package, description: "Le colis est à prendre à la boutique." },
    collected: { label: "Collectée", tone: "info", icon: PackageCheck, description: "Vous avez le colis." },
    in_transit: { label: "En transit", tone: "info", icon: Truck },
    arrived: { label: "Arrivé", tone: "warning", icon: MapPin, description: "Vous êtes chez le client : le colis reste à remettre." },
    delivered: { label: "Terminée", tone: "success", icon: CheckCircle2 },
    failed: { label: "Échec", tone: "danger", icon: CircleAlert, description: "La tentative de livraison a échoué." },
    returning: { label: "Retour vers le vendeur", tone: "danger", icon: Undo2, description: "Colis refusé : il repart vers la boutique." },
    returned: { label: "Retourné au vendeur", tone: "neutral", icon: Undo2 },
    canceled: { label: "Annulée", tone: "neutral", icon: Ban, description: "La commande a été annulée : plus rien n'est à livrer." },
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
    paid: { label: "Payé", tone: "success", icon: Banknote },
    partial: { label: "Payé en partie", tone: "warning", icon: CircleDashed, description: "COD Mixte : un seul des deux frais est réglé." },
    cod_pending: { label: "À encaisser", tone: "warning", icon: Banknote, description: "Montant à collecter à la remise du colis." },
    pending: { label: "En attente", tone: "warning", icon: Clock, description: "Le paiement de la commande n'est pas encore reçu." },
    unpaid: { label: "Non réglé", tone: "warning", icon: Clock, description: "La commande n'est pas encore réglée." },
    hold: { label: "En vérification", tone: "warning", icon: ShieldAlert },
    refunded: { label: "Remboursé", tone: "neutral", icon: Undo2 },
    failed: { label: "Non payé", tone: "danger", icon: XCircle },
  },
});

/**
 * A courier's cash handed to the agency (`CodRemittanceService::STATUS_*`):
 * the agency verifies or disputes it, Feredia settles it.
 */
export const codRemittanceStatus = defineStatusRegistry({
  domain: "cod-remittance",
  statuses: {
    pending: { label: "À vérifier", tone: "warning", icon: Clock, description: "Confirmez que le livreur vous a bien remis ces espèces." },
    verified: { label: "Reçue", tone: "info", icon: CheckCircle2, description: "Réception confirmée : en attente de l'encaissement par Feredia." },
    settled: { label: "Encaissée", tone: "success", icon: Banknote, description: "Feredia a encaissé la remise : les commandes couvertes sont réglables." },
    disputed: { label: "Contestée", tone: "danger", icon: MessageSquareWarning, description: "Un écart a été signalé : l'équipe Feredia l'examine." },
  },
});

/** `App\Enums\Products\ProductStatus` (integer-backed: 0–6). */
export const productStatus = defineStatusRegistry({
  domain: "product",
  statuses: {
    draft: { label: "Brouillon", tone: "neutral", icon: PencilLine },
    submitted: { label: "En validation", tone: "warning", icon: Clock, description: "Soumis, en attente de modération." },
    active: { label: "En ligne", tone: "success", icon: Globe, description: "Approuvé et visible par les acheteurs." },
    rejected: { label: "Rejeté", tone: "danger", icon: XCircle },
    archived: { label: "Archivé", tone: "neutral", icon: Archive },
    changes_requested: { label: "À corriger", tone: "warning", icon: MessageSquareWarning, description: "Corrections demandées par la modération avant la mise en ligne." },
    suspended: { label: "Suspendu", tone: "danger", icon: Ban },
    unpublished: { label: "Hors ligne", tone: "neutral", icon: EyeOff, description: "Approuvé, retiré de la vente par le vendeur." },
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
    in_stock: { label: "En stock", tone: "success", icon: CheckCircle2 },
    low_stock: { label: "Stock faible", tone: "warning", icon: AlertTriangle },
    out_of_stock: { label: "Rupture", tone: "danger", icon: PackageX },
  },
});

/** `App\Enums\Payouts\PayoutStatus` — labels and tones follow the enum's own `label()` / `color()`. */
export const payoutStatus = defineStatusRegistry({
  domain: "payout",
  statuses: {
    pending: { label: "En attente", tone: "warning", icon: Clock },
    approved: { label: "Approuvé", tone: "info", icon: ShieldCheck },
    processing: { label: "En cours", tone: "info", icon: Loader },
    paid: { label: "Payé", tone: "success", icon: CheckCircle2 },
    failed: { label: "Échoué", tone: "danger", icon: AlertTriangle },
    rejected: { label: "Rejeté", tone: "danger", icon: XCircle },
    canceled: { label: "Annulé", tone: "neutral", icon: Ban },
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
    pending: { label: "En vérification", tone: "warning", icon: FileSearch, description: "Un opérateur Feredia doit vérifier ce compte avant tout retrait." },
    verified: { label: "Vérifiée", tone: "success", icon: ShieldCheck },
    paused: { label: "Suspendue", tone: "neutral", icon: CircleDashed },
    disabled: { label: "Désactivée", tone: "danger", icon: Ban },
  },
});

/** `App\Enums\KycDocumentStatus` (integer-backed: 0–2) — one uploaded document. */
export const kycDocumentStatus = defineStatusRegistry({
  domain: "kyc-document",
  statuses: {
    pending: { label: "En vérification", tone: "warning", icon: FileSearch },
    approved: { label: "Approuvé", tone: "success", icon: CheckCircle2 },
    rejected: { label: "Rejeté", tone: "danger", icon: XCircle },
  },
  aliases: { "0": "pending", "1": "approved", "2": "rejected" },
});

/** `App\Enums\VerificationRequestStatus` (integer-backed: 0–3) — the KYC request as a whole. */
export const kycRequestStatus = defineStatusRegistry({
  domain: "kyc-request",
  statuses: {
    pending: { label: "En vérification", tone: "warning", icon: FileSearch },
    approved: { label: "Approuvée", tone: "success", icon: ShieldCheck },
    rejected: { label: "Rejetée", tone: "danger", icon: XCircle },
    needs_more_info: { label: "Infos requises", tone: "info", icon: MessageSquareWarning },
  },
  aliases: { "0": "pending", "1": "approved", "2": "rejected", "3": "needs_more_info" },
});

/** `App\Enums\Delivery\CourierStatus` (integer-backed: 1–4) — the courier account. */
export const courierStatus = defineStatusRegistry({
  domain: "courier",
  statuses: {
    active: { label: "Actif", tone: "success", icon: UserCheck },
    suspended: { label: "Suspendu", tone: "danger", icon: Ban },
    inactive: { label: "Inactif", tone: "neutral", icon: UserX },
    pending_kyc: { label: "KYC en attente", tone: "warning", icon: FileSearch },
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
    on_delivery: { label: "En livraison", tone: "info", icon: Truck, description: "Au moins une livraison en cours." },
    available: { label: "Disponible", tone: "success", icon: CheckCircle2, description: "En attente d'une course." },
    paused: { label: "En pause", tone: "neutral", icon: Coffee, description: "Compte mis en pause : aucune course ne lui est proposée." },
    to_verify: { label: "À vérifier", tone: "warning", icon: CircleAlert, description: "Pièces justificatives à vérifier." },
    suspended: { label: "Suspendu", tone: "danger", icon: Ban },
  },
});

/** `App\Domain\SuguBox\Enums\InboundStatus` — stock received at the warehouse. */
export const suguBoxInboundStatus = defineStatusRegistry({
  domain: "sugu-box-inbound",
  statuses: {
    pending: { label: "En attente", tone: "warning", icon: Clock },
    in_progress: { label: "En cours de contrôle", tone: "info", icon: ScanLine },
    completed: { label: "Terminée", tone: "success", icon: PackageCheck },
    cancelled: { label: "Annulée", tone: "neutral", icon: Ban },
  },
});

/** `App\Domain\SuguBox\Enums\OutboundStatus` — order prepared by the warehouse. */
export const suguBoxOutboundStatus = defineStatusRegistry({
  domain: "sugu-box-outbound",
  statuses: {
    pending: { label: "À préparer", tone: "warning", icon: Clock },
    picking: { label: "En préparation", tone: "info", icon: ScanLine },
    packed: { label: "Prête à expédier", tone: "success", icon: Package },
    shipped: { label: "Expédiée", tone: "info", icon: Truck },
    cancelled: { label: "Annulée", tone: "neutral", icon: Ban },
  },
});

/** `App\Domain\SuguBox\Enums\MovementType` — why a quantity changed in a bin of the warehouse. */
export const suguBoxMovementType = defineStatusRegistry({
  domain: "sugu-box-movement",
  statuses: {
    inbound: { label: "Entrée", tone: "success", icon: ArrowDownToLine },
    outbound: { label: "Sortie", tone: "danger", icon: ArrowUpFromLine },
    transfer: { label: "Transfert", tone: "warning", icon: ArrowLeftRight },
    adjustment: { label: "Ajustement", tone: "neutral", icon: Equal },
  },
});

/** `App\Domain\SuguBox\Enums\ListingStatus` */
export const suguBoxListingStatus = defineStatusRegistry({
  domain: "sugu-box-listing",
  statuses: {
    draft: { label: "Brouillon", tone: "neutral", icon: PencilLine },
    published: { label: "Publiée", tone: "success", icon: Globe },
    unpublished: { label: "Dépubliée", tone: "neutral", icon: EyeOff },
    out_of_stock: { label: "Rupture", tone: "danger", icon: PackageX },
  },
});

/**
 * `App\Services\Sellers\Insights\StoreCustomerDirectory::SEGMENTS`: where a
 * customer of a store stands, one segment each. The rules are the server's.
 */
export const customerSegment = defineStatusRegistry({
  domain: "customer-segment",
  statuses: {
    vip: { label: "VIP", tone: "warning", icon: Crown, description: "Parmi vos meilleurs clients, par le montant ou le nombre de commandes." },
    loyal: { label: "Fidèle", tone: "success", icon: Heart, description: "A commandé plusieurs fois dans votre boutique." },
    new: { label: "Nouveau", tone: "info", icon: Sparkles, description: "Client de votre boutique depuis peu." },
    active: { label: "Actif", tone: "success", icon: CircleDot, description: "A commandé récemment." },
    inactive: { label: "Inactif", tone: "neutral", icon: Moon, description: "N'a pas commandé depuis longtemps." },
    prospect: { label: "Sans commande", tone: "neutral", icon: UserPlus, description: "Enregistré par vos soins, n'a pas encore commandé." },
  },
});

/** Computed state of a coupon or a promotion: `Coupon::getStatusAttribute`, `Promotion::getStatusAttribute`. */
export const discountStatus = defineStatusRegistry({
  domain: "discount",
  statuses: {
    active: { label: "Actif", tone: "success", icon: CheckCircle2, description: "Appliqué en ce moment." },
    scheduled: { label: "À venir", tone: "info", icon: CalendarClock, description: "Commencera à sa date de début." },
    expired: { label: "Expiré", tone: "neutral", icon: Clock, description: "Sa date de fin est passée." },
    disabled: { label: "Désactivé", tone: "neutral", icon: CircleSlash, description: "Arrêté par vos soins." },
    exhausted: { label: "Épuisé", tone: "warning", icon: Ban, description: "Sa limite d'utilisations est atteinte." },
  },
});

/** `App\Domain\GroupBuying\Enums\GroupBuyStatus` — the life of a group buy; labels are the backend's own. */
export const groupBuyStatus = defineStatusRegistry({
  domain: "group-buy",
  statuses: {
    open: { label: "En cours", tone: "info", icon: Hourglass, description: "Les clients rejoignent le groupe ; le prix baisse à chaque palier atteint." },
    confirming: { label: "Confirmation", tone: "warning", icon: Clock, description: "Le prix est atteint : les grosses réservations paient d'abord, en ligne. Le palier est recalculé sur ce qui est payé." },
    locked: { label: "Prix obtenu", tone: "success", icon: CheckCircle2, description: "Le prix est figé : chaque membre commande sa part avant la date limite." },
    failed: { label: "Non atteint", tone: "neutral", icon: CircleSlash, description: "Clos sans palier atteint : personne n'a eu le prix de groupe." },
    finished: { label: "Terminé", tone: "neutral", icon: Archive, description: "La période de commande est terminée." },
    cancelled: { label: "Annulé", tone: "neutral", icon: Ban, description: "Arrêté avant la fin. Les acheteurs ne paient rien." },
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
    open: { label: "Ouvert", tone: "warning", icon: CircleDot, description: "Votre demande est enregistrée auprès de l'équipe Feredia." },
    pending_customer: { label: "Réponse attendue", tone: "warning", icon: MessageSquareWarning, description: "L'équipe Feredia attend votre réponse." },
    pending_internal: { label: "En cours", tone: "info", icon: Loader, description: "L'équipe Feredia traite votre demande." },
    escalated: { label: "En cours", tone: "info", icon: Loader, description: "L'équipe Feredia traite votre demande." },
    resolved: { label: "Résolu", tone: "success", icon: CheckCircle2, description: "Demande traitée. Une réponse de votre part la rouvre." },
    closed: { label: "Fermé", tone: "neutral", icon: Archive, description: "Ce ticket ne reçoit plus de réponse." },
  },
});

/* ── SUGU Lanaya (Lot 1) — mirrors App\Domain\Lanaya\Enums ───────────
   Account, identity and application are separate axes on purpose: an
   admitted Lanabaga can be active without any badge (ACC-002). */

/** `App\Domain\Lanaya\Enums\ApplicationStatus` */
export const lanayaApplicationStatus = defineStatusRegistry({
  domain: "lanayaApplication",
  statuses: {
    draft: { label: "Brouillon", tone: "neutral", icon: PencilLine },
    submitted: { label: "Soumise", tone: "info", icon: Inbox },
    in_review: { label: "En revue", tone: "info", icon: FileSearch },
    info_requested: { label: "À compléter", tone: "warning", icon: MessageSquareWarning },
    approved: { label: "Admise", tone: "success", icon: CheckCircle2 },
    rejected: { label: "Refusée", tone: "danger", icon: XCircle },
    withdrawn: { label: "Retirée", tone: "neutral", icon: Undo2 },
  },
});

/** `App\Domain\Lanaya\Enums\AccountStatus` */
export const lanayaAccountStatus = defineStatusRegistry({
  domain: "lanayaAccount",
  statuses: {
    none: { label: "Non ouvert", tone: "neutral", icon: CircleDashed },
    active: { label: "Actif", tone: "success", icon: UserCheck },
    suspended: { label: "Suspendu", tone: "danger", icon: Ban },
    closed: { label: "Fermé", tone: "neutral", icon: CircleSlash },
  },
});

/** `App\Domain\Lanaya\Enums\IdentityStatus` */
export const lanayaIdentityStatus = defineStatusRegistry({
  domain: "lanayaIdentity",
  statuses: {
    none: { label: "Non déposée", tone: "neutral", icon: CircleDashed },
    pending: { label: "À vérifier", tone: "warning", icon: Hourglass },
    verified: { label: "Vérifiée", tone: "success", icon: ShieldCheck },
    rejected: { label: "Refusée", tone: "danger", icon: ShieldAlert },
    expired: { label: "Expirée", tone: "danger", icon: CalendarClock },
  },
});

/** `App\Domain\Lanaya\Enums\DocumentReviewStatus` */
export const lanayaDocumentStatus = defineStatusRegistry({
  domain: "lanayaDocument",
  statuses: {
    pending: { label: "À vérifier", tone: "warning", icon: Hourglass },
    approved: { label: "Validée", tone: "success", icon: CheckCircle2 },
    rejected: { label: "Refusée", tone: "danger", icon: XCircle },
    superseded: { label: "Remplacée", tone: "neutral", icon: Archive },
  },
});

/** `App\Domain\Lanaya\Enums\ReferenceStatus` */
export const lanayaReferenceStatus = defineStatusRegistry({
  domain: "lanayaReference",
  statuses: {
    pending: { label: "Non contactée", tone: "neutral", icon: CircleDashed },
    contacted: { label: "Contactée", tone: "info", icon: Clock },
    validated: { label: "Référence validée", tone: "success", icon: CheckCircle2 },
    no_answer: { label: "Sans réponse", tone: "warning", icon: CircleAlert },
    rejected: { label: "Non confirmée", tone: "danger", icon: XCircle },
  },
});

/** `App\Domain\Lanaya\Enums\AgreementStatus` */
export const lanayaAgreementStatus = defineStatusRegistry({
  domain: "lanayaAgreement",
  statuses: {
    recorded: { label: "À contrôler", tone: "warning", icon: Hourglass },
    valid: { label: "Valide", tone: "success", icon: ShieldCheck },
    rejected: { label: "Refusée au contrôle", tone: "danger", icon: XCircle },
    terminated: { label: "Terminée", tone: "neutral", icon: Archive },
  },
});

/** `App\Domain\Lanaya\Enums\LeadStatus` */
export const lanayaLeadStatus = defineStatusRegistry({
  domain: "lanayaLead",
  statuses: {
    prospect: { label: "Nouveau", tone: "info", icon: Sparkles },
    contacted: { label: "En discussion", tone: "warning", icon: Clock },
    invited: { label: "Invitation envoyée", tone: "info", icon: Inbox },
    no_response: { label: "Sans réponse", tone: "neutral", icon: Moon },
    registered: { label: "Converti", tone: "success", icon: UserCheck },
    lost: { label: "Abandonné", tone: "neutral", icon: UserX },
  },
});

/** `App\Domain\Lanaya\Enums\InvitationStatus` */
export const lanayaInvitationStatus = defineStatusRegistry({
  domain: "lanayaInvitation",
  statuses: {
    open: { label: "En attente", tone: "info", icon: Hourglass },
    accepted: { label: "Acceptée", tone: "success", icon: CheckCircle2 },
    declined: { label: "Refusée", tone: "neutral", icon: XCircle },
    revoked: { label: "Révoquée", tone: "neutral", icon: CircleSlash },
    expired: { label: "Expirée", tone: "warning", icon: CalendarClock },
  },
});

/** `App\Domain\Lanaya\Enums\AssignmentStatus` (DEC-30). */
export const lanayaAssignmentStatus = defineStatusRegistry({
  domain: "lanayaAssignment",
  statuses: {
    proposed: { label: "En attente de l'accord du vendeur", tone: "warning", icon: Hourglass },
    active: { label: "Active", tone: "success", icon: CheckCircle2 },
    declined: { label: "Refusée par le vendeur", tone: "neutral", icon: XCircle },
    cancelled: { label: "Proposition retirée", tone: "neutral", icon: CircleSlash },
    ended: { label: "Terminée", tone: "neutral", icon: Archive },
  },
});

/** `App\Domain\Lanaya\Enums\AttributionStatus` (DEC-31). */
export const lanayaAttributionStatus = defineStatusRegistry({
  domain: "lanayaAttribution",
  statuses: {
    active: { label: "En cours", tone: "success", icon: CheckCircle2 },
    removed: { label: "Retirée", tone: "neutral", icon: CircleSlash },
    replaced: { label: "Réattribuée", tone: "info", icon: Archive },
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
