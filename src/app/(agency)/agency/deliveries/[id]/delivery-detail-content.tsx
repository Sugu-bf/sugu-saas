"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Ban,
  Banknote,
  Bike,
  Check,
  Clock,
  Coins,
  KeyRound,
  Landmark,
  Map as MapIcon,
  MapPin,
  Navigation,
  Package,
  PenLine,
  Phone,
  Plus,
  Printer,
  Repeat,
  RotateCw,
  Star,
  StickyNote,
  Store,
  Truck,
  Undo2,
  User,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  DescriptionList,
  Dialog,
  DialogClose,
  DialogContent,
  ErrorState,
  FormField,
  Money,
  PageHeader,
  Skeleton,
  Textarea,
  cn,
  type DescriptionItem,
  type PageAction,
} from "@/design-system";
import {
  DeliveryActionDialogs,
  assignLabelOf,
  statusActionOf,
  statusActionsFor,
  type DeliveryIntent,
} from "@/features/agency/components/delivery-actions";
import { DeliveryPayment, DeliveryStatus } from "@/features/agency/components/delivery-bits";
import { DeliverySlip } from "@/features/agency/components/delivery-slip";
import { JourneyBanner, JourneyTimeline } from "@/features/agency/components/journey";
import { AgencyPage } from "@/features/agency/components/page";
import { CopyButton, Panel, WhatsAppLink } from "@/features/agency/components/panel";
import { vehicleLabel } from "@/features/agency/couriers/contract";
import { deliveryLabel, type DeliveryDetail } from "@/features/agency/deliveries/contract";
import { useDelivery, useDeliveryAction } from "@/features/agency/deliveries/hooks";
import { buildJourneyView } from "@/features/agency/deliveries/journey";
import { codMixteSummaryOf, paymentMethodLabel, priorityLabel } from "@/features/agency/deliveries/payment";
import { describeAgencyFailure } from "@/features/agency/errors";
import {
  formatCount,
  formatDayTime,
  formatLongDate,
  formatLongDateTime,
  formatRate,
  formatTime,
  mapsPointHref,
  mapsSearchHref,
  parseDate,
  relativeTime,
  telHref,
} from "@/features/agency/format";
import { formatNumber } from "@/i18n/format";

import { useAgencyName } from "@/features/agency/session";

const LIST = "/agency/deliveries";

type DetailT = ReturnType<typeof useTranslations<"agency.deliveryDetail">>;

/** The one thing the delivery asks of the agency now, if any. */
function primaryIntentOf(delivery: DeliveryDetail, t: DetailT, locale: string): { label: string; icon: LucideIcon; intent: DeliveryIntent } | null {
  if (delivery.awaitingDecision) return { label: t("primary.accept"), icon: Check, intent: { kind: "accept", delivery } };
  if (delivery.status === "delivery_failed" && delivery.canAssign) return { label: t("primary.retry"), icon: RotateCw, intent: { kind: "assign", delivery } };
  if (delivery.canAssign && !delivery.courier) return { label: t("primary.assign"), icon: UserPlus, intent: { kind: "assign", delivery } };
  for (const status of ["delivered", "in_transit"]) {
    const action = statusActionOf(status, locale);
    if (action && delivery.nextStatuses.includes(status)) return { label: action.label, icon: action.icon, intent: { kind: "status", delivery, status } };
  }
  return null;
}

/** Statuses after which the parcel is no longer on its way to the customer. */
const ENDED_STATUSES = ["delivered", "delivery_failed", "returning", "returned", "canceled"];

/** When the parcel is expected, as far as the delivery says. */
function Expected({ delivery }: { delivery: DeliveryDetail }) {
  const t = useTranslations("agency.deliveryDetail");
  const locale = useLocale();
  const over = ENDED_STATUSES.includes(delivery.status);
  const eta = parseDate(delivery.eta);
  if (over || (!eta && !delivery.schedule)) return null;

  const sameDay = eta && eta.toDateString() === new Date().toDateString();
  const slot = delivery.schedule && [delivery.schedule.from, delivery.schedule.to].filter(Boolean).join(" – ");
  const value = eta
    ? sameDay
      ? formatTime(delivery.eta, locale)
      : formatDayTime(delivery.eta, undefined, locale)
    : [delivery.schedule?.date ? formatLongDate(delivery.schedule.date, locale) : null, slot].filter(Boolean).join(", ");

  return (
    <div className="flex items-center gap-2.5">
      <Clock className={cn("size-5 shrink-0", delivery.late ? "text-danger-icon" : "text-foreground-subtle")} aria-hidden="true" />
      <div>
        <p className="text-meta text-foreground-muted">{delivery.late ? t("expected.late") : eta ? t("expected.eta") : t("expected.slot")}</p>
        <p className={cn("text-section-title tabular-nums", delivery.late ? "text-danger-fg" : "text-foreground")}>{value}</p>
      </div>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-body text-foreground-muted">{children}</p>;
}

export function DeliveryDetailContent({ id }: { id: string }) {
  const t = useTranslations("agency.deliveryDetail");
  const locale = useLocale();
  const router = useRouter();
  const query = useDelivery(id);
  const agencyName = useAgencyName();
  const noteAction = useDeliveryAction();
  const [intent, setIntent] = useState<DeliveryIntent | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const codeAction = useDeliveryAction();
  const [resetOpen, setResetOpen] = useState(false);
  const returnAction = useDeliveryAction();
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnReason, setReturnReason] = useState("");

  if (query.isError) {
    const failure = describeAgencyFailure(query.error, locale);
    return (
      <AgencyPage>
        <PageHeader title={t("title")} back={{ label: t("back"), href: LIST }} />
        <div className="rounded-panel border border-border bg-surface">
          <ErrorState
            title={failure.kind === "not_found" ? t("notFound") : t("loadFailed")}
            description={failure.message}
            onRetry={failure.kind === "not_found" ? undefined : () => query.refetch()}
            retrying={query.isFetching}
          />
        </div>
      </AgencyPage>
    );
  }

  if (!query.isSuccess) return <DeliveryDetailSkeleton />;

  const delivery = query.data;
  const name = deliveryLabel(delivery.reference, locale);
  const view = buildJourneyView(delivery, locale);
  const primary = primaryIntentOf(delivery, t, locale);
  const cod = codMixteSummaryOf(delivery, locale);
  const method = paymentMethodLabel(delivery.paymentMethod, locale);
  const address = [delivery.recipient.address, delivery.addressLine2, delivery.zone?.name, delivery.recipient.city].filter(Boolean).join(", ");
  const { courier, position } = delivery;
  // Nothing is priced any more once the parcel is delivered, on its way back, or its order cancelled.
  const closed = ["delivered", "returning", "returned", "canceled"].includes(delivery.status);

  const primaryStatus = primary?.intent.kind === "status" ? primary.intent.status : null;
  const secondaryActions: PageAction[] = [
    // Beside « Relancer la livraison »: the other way out of a failed attempt.
    ...(delivery.canReturnToVendor ? [{ label: t("actions.returnToVendor"), icon: Undo2, onSelect: () => setReturnOpen(true) }] : []),
    { label: t("actions.print"), icon: Printer, onSelect: () => window.print() },
    ...(delivery.recipient.phone ? [{ label: t("actions.callCustomer"), icon: Phone, href: telHref(delivery.recipient.phone) }] : []),
    ...(delivery.canReassign && courier ? [{ label: t("actions.reassign"), icon: Repeat, onSelect: () => setIntent({ kind: "assign", delivery }) }] : []),
    ...(address ? [{ label: t("actions.openMap"), icon: MapIcon, href: mapsSearchHref(address) }] : []),
  ];
  const moreActions: PageAction[] = [
    ...statusActionsFor(delivery, locale)
      .filter(({ status }) => status !== primaryStatus)
      .map(({ status, action }) => ({
        label: action.label,
        icon: action.icon,
        tone: action.tone,
        onSelect: () => setIntent({ kind: "status", delivery, status }),
      })),
    ...(closed ? [] : [{ label: t("actions.editPrice"), icon: PenLine, onSelect: () => setIntent({ kind: "price", delivery }) }]),
    ...(delivery.awaitingDecision ? [{ label: t("actions.refuse"), icon: Ban, tone: "danger" as const, onSelect: () => setIntent({ kind: "refuse", delivery }) }] : []),
  ];

  const parcel: DescriptionItem[] = [
    {
      label: t("parcel.number"),
      value: (
        <span className="inline-flex items-center gap-1">
          <span className="font-semibold tabular-nums">{name}</span>
          {delivery.reference && <CopyButton value={delivery.reference} label={t("parcel.copyNumber")} />}
        </span>
      ),
    },
    { label: t("parcel.origin"), value: delivery.manual ? t("parcel.manual") : t("parcel.marketplace") },
    ...(delivery.pickup?.name ? [{ label: t("parcel.sender"), value: delivery.pickup.name }] : []),
    ...(delivery.items.length > 0 ? [{ label: t("parcel.content"), value: delivery.items.map((item) => (item.quantity > 1 ? `${item.quantity} × ${item.name}` : item.name)).join(", ") }] : []),
    { label: t("parcel.quantity"), value: t("parcel.items", { count: delivery.itemsCount, formatted: formatCount(delivery.itemsCount, locale) }) },
    { label: t("parcel.goodsValue"), value: <Money francs={delivery.goodsFrancs} /> },
    { label: t("parcel.priority"), value: priorityLabel(delivery.priority, locale) },
  ];

  // A second click before the button is drawn disabled sends nothing more: the mutation is in flight once (single-flight).
  async function submitNote(event: React.FormEvent) {
    event.preventDefault();
    const memo = note.trim();
    if (memo === "") {
      setNoteError(t("note.required"));
      return;
    }
    try {
      await noteAction.mutateAsync({ type: "note", id: delivery.id, memo });
      toast.success(t("note.added"));
      setNote("");
      setNoteOpen(false);
    } catch (error) {
      toast.error(describeAgencyFailure(error, locale).message);
    }
  }

  async function resetCode() {
    try {
      await codeAction.mutateAsync({ type: "reset_code", id: delivery.id });
      toast.success(t("code.reset"));
    } catch (error) {
      toast.error(describeAgencyFailure(error, locale).message);
      // Keeps the dialog open: the page is refetched by the mutation.
      throw error;
    }
  }

  async function submitReturn(event: React.FormEvent) {
    event.preventDefault();
    try {
      await returnAction.mutateAsync({ type: "return_to_vendor", id: delivery.id, reason: returnReason.trim() || undefined });
      toast.success(t("return.done", { name }));
      setReturnReason("");
      setReturnOpen(false);
    } catch (error) {
      toast.error(describeAgencyFailure(error, locale).message);
    }
  }

  return (
    <AgencyPage>
      <div className="flex flex-col gap-4 print:hidden">
        <PageHeader
          title={t("titleOf", { name })}
          back={{ label: t("back"), href: LIST }}
          titleAddon={
            <>
              <DeliveryStatus delivery={delivery} />
              {delivery.codMixte && (
                <Badge tone="warning" icon={Coins} title={t("codMixteHint")}>
                  {t("codMixte")}
                </Badge>
              )}
            </>
          }
          description={
            <>
              {t("createdOn", { date: formatLongDateTime(delivery.createdAt, locale) })}
              <span aria-hidden="true"> · </span>
              {delivery.manual ? t("byAgency") : delivery.pickup?.name ? t("requestFrom", { shop: delivery.pickup.name }) : t("requestMarketplace")}
            </>
          }
          primaryAction={primary ? { label: primary.label, icon: primary.icon, onSelect: () => setIntent(primary.intent) } : undefined}
          secondaryActions={secondaryActions}
          moreActions={moreActions}
          stackActions
        />

        {delivery.refusalReason && (
          <Alert tone="danger" title={t("refusedTitle")}>
            {delivery.refusalReason}
          </Alert>
        )}

        {delivery.deliveryCodeLocked && (
          <Alert
            tone="warning"
            title={t("code.lockedTitle")}
            actionsPlacement="end"
            actions={
              delivery.canResetDeliveryCode && (
                <Button icon={KeyRound} onClick={() => setResetOpen(true)}>
                  {t("code.resetAction")}
                </Button>
              )
            }
          >
            {t("code.locked", { attempts: Math.max(0, delivery.deliveryCodeAttempts) })}
            {delivery.canResetDeliveryCode ? t("code.canReset") : t("code.cannotReset")}
          </Alert>
        )}

        {delivery.status === "returning" && (
          <Alert tone="info" title={t("return.inProgressTitle")}>
            {t("return.inProgress")}
          </Alert>
        )}

        {view && (
          <JourneyBanner
            view={view}
            aside={
              <>
                <Expected delivery={delivery} />
                {position && (
                  <Button asChild icon={Navigation}>
                    {/* The last point his phone sent, not a parcel followed live: said as what it is. */}
                    <a href={mapsPointHref(position.lat, position.lng)} target="_blank" rel="noreferrer">
                      {t("lastPosition")}
                    </a>
                  </Button>
                )}
              </>
            }
          />
        )}

        <div
          className={cn(
            "grid gap-4 [grid-template-areas:'client''address''courier''tracking''parcel''payment''notes']",
            "md:grid-cols-2 md:[grid-template-areas:'client_tracking''address_tracking''courier_payment''parcel_notes']",
            "xl:grid-cols-3 xl:[grid-template-areas:'parcel_client_tracking''address_payment_tracking''courier_notes_tracking']",
          )}
        >
          <Panel
            title={t("client.title")}
            icon={User}
            tone="info"
            className="[grid-area:client]"
            actions={
              delivery.recipient.phone && (
                <Button asChild size="compact">
                  <Link href={`${LIST}?q=${encodeURIComponent(delivery.recipient.phone)}`}>{t("client.deliveries")}</Link>
                </Button>
              )
            }
          >
            <div className="flex items-center gap-3">
              <Avatar name={delivery.recipient.name ?? t("client.avatarFallback")} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-section-title text-foreground">{delivery.recipient.name ?? t("client.noName")}</p>
                {delivery.recipient.phone && (
                  <p className="flex items-center gap-1 text-body text-foreground tabular-nums">
                    <a href={telHref(delivery.recipient.phone)} className="rounded-compact underline-offset-2 hover:underline">
                      {delivery.recipient.phone}
                    </a>
                    <CopyButton value={delivery.recipient.phone} label={t("client.copyPhone")} />
                  </p>
                )}
              </div>
            </div>
            {delivery.recipientRecord && (
              <DescriptionList
                className="mt-2 -mb-2"
                items={[
                  ...(delivery.recipientRecord.email
                    ? [
                        {
                          label: t("client.email"),
                          value: (
                            <a href={`mailto:${delivery.recipientRecord.email}`} className="rounded-compact break-all underline-offset-2 hover:underline">
                              {delivery.recipientRecord.email}
                            </a>
                          ),
                        },
                      ]
                    : []),
                  {
                    label: t("client.history"),
                    value: t("client.historyValue", { count: delivery.recipientRecord.deliveriesCount, formatted: formatCount(delivery.recipientRecord.deliveriesCount, locale) }),
                  },
                ]}
              />
            )}
          </Panel>

          <Panel
            title={t("address.title")}
            icon={MapPin}
            className="[grid-area:address]"
            actions={
              address && (
                <Button asChild size="compact">
                  <a href={mapsSearchHref(address)} target="_blank" rel="noreferrer">
                    {t("address.route")}
                  </a>
                </Button>
              )
            }
          >
            {address ? (
              <address className="text-body text-foreground not-italic">
                {delivery.zone && <span className="block font-semibold">{delivery.zone.name}</span>}
                <span className="block">{delivery.recipient.address}</span>
                {delivery.addressLine2 && <span className="block">{delivery.addressLine2}</span>}
                {delivery.recipient.city && <span className="block">{delivery.recipient.city}</span>}
              </address>
            ) : (
              <Empty>{t("address.none")}</Empty>
            )}
            {delivery.directions && (
              <p className="mt-3 flex gap-2.5 rounded-control bg-surface-subtle p-3 text-body text-foreground">
                <Landmark className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
                <span>
                  <span className="block text-meta font-medium text-foreground-muted">{t("address.landmark")}</span>
                  {delivery.directions}
                </span>
              </p>
            )}
            {delivery.pickup && (delivery.pickup.address || delivery.pickup.name) && (
              <p className="mt-3 flex gap-2.5 border-t border-border pt-3 text-body text-foreground">
                <Store className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-meta font-medium text-foreground-muted">{t("address.pickup")}</span>
                  {delivery.pickup.name && <span className="block font-medium">{delivery.pickup.name}</span>}
                  {delivery.pickup.address && <span className="block">{delivery.pickup.address}</span>}
                  {delivery.pickup.phone && (
                    <a href={telHref(delivery.pickup.phone)} className="rounded-compact tabular-nums underline-offset-2 hover:underline">
                      {delivery.pickup.phone}
                    </a>
                  )}
                </span>
              </p>
            )}
          </Panel>

          <Panel
            title={t("courier.title")}
            icon={Bike}
            className="[grid-area:courier]"
            actions={
              (delivery.canReassign || (delivery.canAssign && !delivery.awaitingDecision)) && (
                <Button size="compact" icon={courier ? Repeat : UserPlus} onClick={() => setIntent({ kind: "assign", delivery })}>
                  {assignLabelOf(delivery, locale)}
                </Button>
              )
            }
          >
            {courier ? (
              <>
                <div className="flex items-center gap-3">
                  <Avatar name={courier.name} size="lg" />
                  <div className="min-w-0">
                    <Link href={`/agency/drivers/${courier.id}`} className="block truncate rounded-compact text-section-title text-foreground underline-offset-2 hover:underline">
                      {courier.name}
                    </Link>
                    {courier.phone && (
                      <p className="flex items-center gap-1 text-body text-foreground tabular-nums">
                        <a href={telHref(courier.phone)} className="rounded-compact underline-offset-2 hover:underline">
                          {courier.phone}
                        </a>
                        <CopyButton value={courier.phone} label={t("courier.copyPhone")} />
                        <WhatsAppLink phone={courier.phone} name={courier.name} />
                      </p>
                    )}
                  </div>
                </div>
                <ul aria-label={t("courier.figures")} className="mt-3 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-3">
                  <li className="flex min-w-0 items-start gap-2">
                    <Truck className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
                    <p className="min-w-0">
                      <span className="sr-only">{t("courier.vehicle")}</span>
                      <span className="block text-body font-medium whitespace-nowrap text-foreground">{vehicleLabel(courier.vehicleType, locale) ?? t("courier.notProvided")}</span>
                      {courier.vehiclePlate && <span className="block text-meta whitespace-nowrap text-foreground-muted tabular-nums">{courier.vehiclePlate}</span>}
                    </p>
                  </li>
                  <li className="min-w-0">
                    <span className="block text-body font-medium whitespace-nowrap text-foreground tabular-nums">
                      {courier.totalDeliveries === null ? t("courier.noDeliveries") : t("courier.deliveries", { count: courier.totalDeliveries, formatted: formatCount(courier.totalDeliveries, locale) })}
                    </span>
                    <span className="block text-meta whitespace-nowrap text-foreground-muted tabular-nums">
                      {courier.successRate === null ? t("courier.noRate") : t("courier.rate", { rate: formatRate(courier.successRate, locale) })}
                    </span>
                  </li>
                  <li className="flex min-w-0 items-start gap-2">
                    <Star className="mt-0.5 size-4 shrink-0 text-warning-icon" aria-hidden="true" />
                    <p className="min-w-0">
                      <span className="sr-only">{t("courier.rating")}</span>
                      <span className="block text-body font-medium text-foreground tabular-nums">{courier.rating === null ? "—" : formatNumber(courier.rating, { locale })}</span>
                      <span className="block text-meta whitespace-nowrap text-foreground-muted tabular-nums">
                        {courier.ratingCount ? t("courier.reviews", { count: courier.ratingCount, formatted: formatCount(courier.ratingCount, locale) }) : t("courier.noReviews")}
                      </span>
                    </p>
                  </li>
                </ul>
              </>
            ) : (
              <Empty>{delivery.awaitingDecision ? t("courier.acceptFirst") : t("courier.none")}</Empty>
            )}
          </Panel>

          <Panel
            title={t("tracking.title")}
            icon={Clock}
            className="[grid-area:tracking]"
            actions={
              position && (
                <Button asChild size="compact">
                  <a href={mapsPointHref(position.lat, position.lng)} target="_blank" rel="noreferrer">
                    {t("tracking.seeMap")}
                  </a>
                </Button>
              )
            }
          >
            {view ? (
              <JourneyTimeline
                view={view}
                currentNote={
                  position && (
                    <a
                      href={mapsPointHref(position.lat, position.lng)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 rounded-control bg-success-bg px-3 py-2 text-body text-foreground hover:underline"
                    >
                      <MapPin className="size-4 shrink-0 text-success-icon" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        {position.distanceKm !== null ? t("tracking.distance", { distance: formatNumber(position.distanceKm, { locale }) }) : t("tracking.lastKnown")}
                        {relativeTime(position.recordedAt, undefined, locale) && <span className="text-foreground-muted"> · {relativeTime(position.recordedAt, undefined, locale)?.toLowerCase()}</span>}
                      </span>
                    </a>
                  )
                }
              />
            ) : (
              <Empty>{t("tracking.unavailable")}</Empty>
            )}
          </Panel>

          <Panel title={t("parcel.title")} icon={Package} className="[grid-area:parcel]">
            <DescriptionList items={parcel} className="-my-2" />
            {delivery.instructions && (
              <p className="mt-3 rounded-control bg-surface-subtle p-3 text-body text-foreground">
                <span className="block text-meta font-medium text-foreground-muted">{t("parcel.instructions")}</span>
                {delivery.instructions}
              </p>
            )}
          </Panel>

          <Panel
            title={t("payment.title")}
            icon={Banknote}
            tone="warning"
            className="[grid-area:payment]"
            actions={
              delivery.codMixte && (
                <Badge tone="warning" icon={Coins}>
                  {t("codMixte")}
                </Badge>
              )
            }
          >
            {cod ? (
              <DescriptionList
                className="-my-2"
                items={[
                  ...cod.lines.map((line) => ({
                    label: line.label,
                    value: (
                      <span className="inline-flex flex-wrap items-center justify-end gap-2">
                        <Money equivalent={false} francs={line.francs} />
                        <Badge tone={line.paid ? "success" : "warning"}>{line.paid ? t("payment.paid") : t("payment.due")}</Badge>
                      </span>
                    ),
                  })),
                  { label: t("payment.alreadyPaid"), value: <Money equivalent={false} francs={cod.paidFrancs} className="font-semibold text-success-fg" /> },
                  { label: t("payment.left"), value: <Money equivalent={false} francs={cod.dueFrancs} className={cn("font-semibold", cod.dueFrancs > 0 && "text-danger-fg")} /> },
                  { label: t("payment.status"), value: <DeliveryPayment delivery={delivery} /> },
                ]}
              />
            ) : (
              <DescriptionList
                className="-my-2"
                items={[
                  { label: t("payment.fee"), value: <Money francs={delivery.feeFrancs} className="font-semibold" /> },
                  { label: t("payment.goodsValue"), value: <Money francs={delivery.goodsFrancs} /> },
                  // The total of a marketplace order also holds the delivery its customer pays: said apart, not passed for goods.
                  ...(delivery.orderTotalFrancs !== delivery.goodsFrancs ? [{ label: t("payment.orderTotal"), value: <Money francs={delivery.orderTotalFrancs} /> }] : []),
                  ...(method ? [{ label: t("payment.method"), value: method }] : []),
                  { label: t("payment.status"), value: <DeliveryPayment delivery={delivery} /> },
                ]}
              />
            )}
            {cod && method && <p className="mt-3 text-meta text-foreground-muted">{t("payment.methodLine", { method })}</p>}
          </Panel>

          <Panel
            title={t("notes.title")}
            icon={StickyNote}
            tone="neutral"
            className="[grid-area:notes]"
            actions={
              <Button size="compact" icon={Plus} onClick={() => setNoteOpen(true)}>
                {t("notes.add")}
              </Button>
            }
          >
            {delivery.notes.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {delivery.notes.map((entry) => (
                  <li key={entry.id} className="flex gap-2.5 rounded-control bg-surface-subtle p-3">
                    <Avatar name={entry.author} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="text-body font-medium text-foreground">{entry.author}</span>
                        <time dateTime={entry.at} className="text-meta text-foreground-muted tabular-nums">
                          {formatDayTime(entry.at, undefined, locale)}
                        </time>
                      </p>
                      <p className="mt-0.5 text-body break-words whitespace-pre-line text-foreground">{entry.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>{t("notes.empty")}</Empty>
            )}
          </Panel>
        </div>
      </div>

      <DeliverySlip delivery={delivery} agencyName={agencyName} />

      <DeliveryActionDialogs
        intent={intent}
        onClose={() => setIntent(null)}
        // A refused request is no longer one of the agency's deliveries: its page has nothing left to show.
        onDone={(done) => done.kind === "refuse" && router.push(LIST)}
      />

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title={t("code.resetTitle", { name })}
        description={t("code.resetDescription")}
        confirmLabel={t("code.resetAction")}
        confirmIcon={KeyRound}
        onConfirm={resetCode}
      />

      <Dialog open={returnOpen} onOpenChange={(open) => !returnAction.isPending && setReturnOpen(open)}>
        <DialogContent
          size="sm"
          title={t("return.title", { name })}
          description={t("return.description")}
          footer={
            <>
              <DialogClose asChild>
                <Button disabled={returnAction.isPending}>{t("return.cancel")}</Button>
              </DialogClose>
              <Button type="submit" form="delivery-return-form" variant="destructive" icon={Undo2} loading={returnAction.isPending}>
                {t("return.confirm")}
              </Button>
            </>
          }
        >
          <form id="delivery-return-form" onSubmit={submitReturn} noValidate>
            <FormField label={t("return.reason")} hint={t("return.reasonHint")}>
              <Textarea
                rows={3}
                maxLength={500}
                value={returnReason}
                onChange={(event) => setReturnReason(event.target.value)}
                placeholder={t("return.placeholder")}
              />
            </FormField>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={noteOpen} onOpenChange={(open) => !noteAction.isPending && setNoteOpen(open)}>
        <DialogContent
          size="sm"
          title={t("note.title")}
          description={t("note.description", { name })}
          footer={
            <>
              <DialogClose asChild>
                <Button disabled={noteAction.isPending}>{t("note.cancel")}</Button>
              </DialogClose>
              <Button type="submit" form="delivery-note-form" variant="primary" icon={Check} loading={noteAction.isPending}>
                {t("note.save")}
              </Button>
            </>
          }
        >
          <form id="delivery-note-form" onSubmit={submitNote} noValidate>
            <FormField label={t("note.label")} required error={noteError}>
              <Textarea
                rows={4}
                maxLength={1000}
                value={note}
                onChange={(event) => {
                  setNote(event.target.value);
                  setNoteError(null);
                }}
                placeholder={t("note.placeholder")}
              />
            </FormField>
          </form>
        </DialogContent>
      </Dialog>
    </AgencyPage>
  );
}

export function DeliveryDetailSkeleton() {
  const t = useTranslations("agency.deliveryDetail");
  return (
    <AgencyPage aria-busy>
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Skeleton className="h-5 w-40" />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-control w-48 rounded-button" />
      </div>
      <Skeleton className="h-36 rounded-panel" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-52 rounded-panel" />
        ))}
      </div>
    </AgencyPage>
  );
}
