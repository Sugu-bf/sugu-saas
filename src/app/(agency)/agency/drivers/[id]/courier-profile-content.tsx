"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowRight,
  Ban,
  Bike,
  CalendarDays,
  Car,
  Check,
  CircleAlert,
  CircleCheck,
  CirclePause,
  CirclePlay,
  Clock,
  ExternalLink,
  FileText,
  HandCoins,
  History,
  IdCard,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Pencil,
  Percent,
  Phone,
  Plus,
  Send,
  ShieldCheck,
  ShieldX,
  Siren,
  Star,
  Timer,
  Truck,
  Undo2,
  User,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  DataTable,
  DescriptionList,
  Dialog,
  DialogClose,
  DialogContent,
  ErrorState,
  FormField,
  Input,
  Money,
  PageHeader,
  Select,
  Skeleton,
  Stat,
  StatusBadge,
  cn,
  formatMoneyFromFrancs,
  iconTileClass,
  type DataTableColumn,
  type DescriptionItem,
  type PageAction,
  type Tone,
} from "@/design-system";
import { CourierActionDialogs, courierAbilities, type CourierIntent } from "@/features/agency/components/courier-actions";
import { DeliveryActionDialogs, type DeliveryIntent } from "@/features/agency/components/delivery-actions";
import { DeliveryRowActions } from "@/features/agency/components/delivery-row-actions";
import { DeliveryLink, DeliveryStatus, Destination } from "@/features/agency/components/delivery-bits";
import { AgencyPage, KpiMoney, KpiRow } from "@/features/agency/components/page";
import { Panel } from "@/features/agency/components/panel";
import { StaticMap } from "@/features/agency/components/static-map";
import { DOCUMENT_TYPES, documentLabel, vehicleLabel, type Courier, type CourierDayEvent, type CourierDetail, type CourierDocument } from "@/features/agency/couriers/contract";
import { courierDocumentFilePath } from "@/features/agency/couriers/api";
import { useCourier, useCourierAction } from "@/features/agency/couriers/hooks";
import type { DeliveryRow } from "@/features/agency/deliveries/contract";
import { describeAgencyFailure } from "@/features/agency/errors";
import { useAgencyId } from "@/features/agency/session";
import {
  formatCount,
  formatDay,
  formatDayTime,
  formatDuration,
  formatLongDate,
  formatRate,
  formatTime,
  mapsPointHref,
  parseDate,
  relativeTime,
  since,
  telHref,
  whatsappHref,
} from "@/features/agency/format";

const LIST = "/agency/drivers";

type ProfileT = ReturnType<typeof useTranslations<"agency.courierProfile">>;

/** The icon of a vehicle, by the type the API sends (French or English codes). */
const VEHICLE_ICON: Record<string, LucideIcon> = { moto: Bike, motorcycle: Bike, velo: Bike, bike: Bike, voiture: Car, car: Car, tricycle: Truck };
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-body text-foreground-muted">{children}</p>;
}

// ── Day events ──────────────────────────────────────────────

type EventKey = "assigned" | "picked_up" | "in_transit" | "arrived" | "delivered" | "delivery_failed" | "returning" | "returned" | "canceled" | "incident" | "proof_submitted" | "note";

/** Each event is named by `courierProfile.events.<key>`. */
const EVENT: Record<EventKey, { icon: LucideIcon; tone: Tone | "brand" }> = {
  assigned: { icon: UserCheck, tone: "info" },
  picked_up: { icon: Package, tone: "brand" },
  in_transit: { icon: Truck, tone: "info" },
  arrived: { icon: MapPin, tone: "info" },
  delivered: { icon: CircleCheck, tone: "success" },
  delivery_failed: { icon: CircleAlert, tone: "danger" },
  returning: { icon: Undo2, tone: "danger" },
  returned: { icon: Undo2, tone: "neutral" },
  canceled: { icon: Ban, tone: "neutral" },
  incident: { icon: Siren, tone: "danger" },
  proof_submitted: { icon: FileText, tone: "success" },
  note: { icon: FileText, tone: "neutral" },
};

const isEventKey = (value: string): value is EventKey => Object.hasOwn(EVENT, value);

/** An event is named by the status it led to, else by its type; an unknown one is still listed. */
function eventOf(event: CourierDayEvent, t: ProfileT): { label: string; icon: LucideIcon; tone: Tone | "brand" } {
  const key = [event.status ?? "", event.type].find(isEventKey);
  if (!key) return { label: t("events.fallback"), icon: Clock, tone: "neutral" };
  return { label: t(`events.${key}`), ...EVENT[key] };
}

function DayEvents({ events }: { events: CourierDayEvent[] }) {
  const t = useTranslations("agency.courierProfile");
  const locale = useLocale();
  const [all, setAll] = useState(false);
  if (events.length === 0) return <Empty>{t("day.empty")}</Empty>;
  const shown = all ? events : events.slice(0, DAY_EVENTS_SHOWN);
  return (
    <>
    <ol className="flex flex-col">
      {shown.map((event, index) => {
        const { label, icon: Icon, tone } = eventOf(event, t);
        const last = index === shown.length - 1;
        return (
          <li key={`${event.at}-${index}`} className="flex gap-3">
            <time dateTime={event.at} className="w-10 shrink-0 pt-1.5 text-meta text-foreground-muted tabular-nums">
              {formatTime(event.at, locale)}
            </time>
            <div className="flex flex-col items-center">
              <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-control", iconTileClass[tone])}>
                <Icon className="size-4" aria-hidden="true" />
              </span>
              {!last && <span className="my-1 w-px flex-1 bg-border" aria-hidden="true" />}
            </div>
            <div className={cn("min-w-0 flex-1 pt-1", !last && "pb-4")}>
              <p className="text-body font-medium text-foreground">{label}</p>
              <p className="truncate text-meta text-foreground-muted">
                <Link href={`/agency/deliveries/${event.deliveryId}`} className="rounded-compact tabular-nums underline-offset-2 hover:underline">
                  {event.reference ?? t("day.noReference")}
                </Link>
                {event.memo && ` · ${event.memo}`}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
    {events.length > DAY_EVENTS_SHOWN && (
      <Button variant="quiet" size="compact" className="mt-3" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? t("day.collapse") : t("day.showAll", { count: events.length })}
      </Button>
    )}
    </>
  );
}

// ── Documents ───────────────────────────────────────────────

function expiryOf(document: CourierDocument, t: ProfileT, locale: string): { text: string; tone: Tone } | null {
  const date = parseDate(document.expiresOn);
  if (!date) return null;
  const days = Math.round((date.getTime() - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  const formatted = formatLongDate(document.expiresOn, locale);
  if (days < 0) return { text: t("expiry.expired", { date: formatted }), tone: "danger" };
  if (days <= 30) return { text: t("expiry.expires", { date: formatted }), tone: "warning" };
  return { text: t("expiry.valid", { date: formatted }), tone: "neutral" };
}

/** The backend takes pictures and PDF up to 5 MB (AddCourierKycDocumentRequest). */
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function AddDocumentDialog({ courier, open, onOpenChange }: { courier: Courier; open: boolean; onOpenChange: (open: boolean) => void }) {
  const action = useCourierAction();
  return (
    <Dialog open={open} onOpenChange={(next) => !action.isPending && onOpenChange(next)}>
      {/* Mounted with the dialog: a dialog reopened starts from an empty form. */}
      {open && <AddDocumentPanel courier={courier} action={action} close={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function AddDocumentPanel({ courier, action, close }: { courier: Courier; action: ReturnType<typeof useCourierAction>; close: () => void }) {
  const t = useTranslations("agency.courierProfile");
  const locale = useLocale();
  const documentTypes = DOCUMENT_TYPES.map((value) => ({ value: value as string, label: documentLabel(value, locale) }));
  const [type, setType] = useState("id_card");
  const [number, setNumber] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!file) next.file = t("document.fileRequired");
    else if (file.size > MAX_FILE_BYTES) next.file = t("document.fileTooLarge");
    else if (!/\.(jpe?g|png|pdf)$/i.test(file.name)) next.file = t("document.fileFormat");
    setErrors(next);
    if (Object.keys(next).length > 0 || !file) return;

    try {
      await action.mutateAsync({
        type: "document",
        id: courier.id,
        document: { type, name: documentLabel(type, locale), number: number.trim() || undefined, expiresOn: expiresOn || undefined, file },
      });
      toast.success(t("document.added"));
      close();
    } catch (error) {
      const failure = describeAgencyFailure(error, locale);
      setErrors({ file: failure.fields["files.0"] ?? failure.fields.files ?? "", number: failure.fields.document_number ?? "", expiresOn: failure.fields.expires_on ?? "" });
      toast.error(failure.message);
    }
  }

  return (
      <DialogContent
        size="sm"
        title={t("document.title")}
        description={t("document.description", { name: courier.name })}
        footer={
          <>
            <DialogClose asChild>
              <Button disabled={action.isPending}>{t("document.cancel")}</Button>
            </DialogClose>
            <Button type="submit" form="courier-document-form" variant="primary" icon={Check} loading={action.isPending}>
              {t("document.submit")}
            </Button>
          </>
        }
      >
        <form id="courier-document-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
          <FormField label={t("document.type")} required>
            <Select value={type} onChange={(event) => setType(event.target.value)} options={documentTypes} />
          </FormField>
          <FormField label={t("document.number")} error={errors.number || null}>
            <Input value={number} onChange={(event) => setNumber(event.target.value)} maxLength={100} autoComplete="off" />
          </FormField>
          <FormField label={t("document.expiresOn")} error={errors.expiresOn || null}>
            <Input type="date" value={expiresOn} onChange={(event) => setExpiresOn(event.target.value)} />
          </FormField>
          {/* A native file field: wired to its label, hint and error by hand. */}
          <FormField id="courier-document-file" label={t("document.file")} required error={errors.file || null} hint={t("document.fileHint")}>
            <input
              id="courier-document-file"
              type="file"
              required
              aria-invalid={errors.file ? true : undefined}
              aria-describedby={errors.file ? "courier-document-file-error courier-document-file-hint" : "courier-document-file-hint"}
              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setErrors((current) => ({ ...current, file: "" }));
              }}
              className="block w-full text-body text-foreground file:mr-3 file:h-control file:cursor-pointer file:rounded-button file:border file:border-solid file:border-border-strong file:bg-surface file:px-3 file:text-label file:font-medium file:text-foreground hover:file:bg-surface-subtle"
            />
          </FormField>
        </form>
      </DialogContent>
  );
}

function CommissionDialog({ courier, rate, own, open, onOpenChange }: { courier: Courier; rate: number; own: boolean; open: boolean; onOpenChange: (open: boolean) => void }) {
  const action = useCourierAction();
  return (
    <Dialog open={open} onOpenChange={(next) => !action.isPending && onOpenChange(next)}>
      {/* Mounted with the dialog: the field starts from the rate of the moment. */}
      {open && <CommissionPanel courier={courier} rate={rate} own={own} action={action} close={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function CommissionPanel({ courier, rate, own, action, close }: { courier: Courier; rate: number; own: boolean; action: ReturnType<typeof useCourierAction>; close: () => void }) {
  const t = useTranslations("agency.courierProfile");
  const locale = useLocale();
  const [value, setValue] = useState(locale === "fr" ? String(rate).replace(".", ",") : String(rate));
  const [error, setError] = useState<string | null>(null);

  async function save(next: number | null) {
    try {
      await action.mutateAsync({ type: "commission", id: courier.id, rate: next });
      toast.success(next === null ? t("commission.reset", { name: courier.name }) : t("commission.set", { name: courier.name, rate: formatRate(next, locale) }));
      close();
    } catch (failure) {
      toast.error(describeAgencyFailure(failure, locale).message);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const next = Number(value.replace(",", ".").trim());
    if (value.trim() === "" || !Number.isFinite(next) || next < 0 || next > 100) {
      setError(t("commission.invalid"));
      return;
    }
    void save(next);
  }

  return (
      <DialogContent
        size="sm"
        title={t("commission.title", { name: courier.name })}
        description={t("commission.description")}
        footer={
          <>
            {own && (
              <Button variant="quiet" disabled={action.isPending} onClick={() => save(null)}>
                {t("commission.backToAgency")}
              </Button>
            )}
            <Button type="submit" form="courier-commission-form" variant="primary" icon={Check} loading={action.isPending}>
              {t("commission.save")}
            </Button>
          </>
        }
      >
        <form id="courier-commission-form" onSubmit={submit} noValidate>
          <FormField label={t("commission.label")} required error={error}>
            <Input
              inputMode="decimal"
              suffix="%"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setError(null);
              }}
            />
          </FormField>
        </form>
      </DialogContent>
  );
}

// ── Page ────────────────────────────────────────────────────

function recentColumns(t: ProfileT, locale: string): DataTableColumn<DeliveryRow>[] {
  return [
  { id: "reference", header: t("columns.number"), mobile: "title", className: "whitespace-nowrap", cell: (delivery) => <DeliveryLink delivery={delivery} /> },
  {
    id: "client",
    header: t("columns.client"),
    mobile: "subtitle",
    className: "@2xl:max-w-36",
    cell: (delivery) => (
      <span className="block truncate" title={delivery.recipient.name ?? undefined}>
        {delivery.recipient.name ?? "—"}
      </span>
    ),
  },
  {
    id: "address",
    header: t("columns.address"),
    // The address gives way first: it is cut with its tooltip, a name should be read whole beside the menu of the row.
    className: "@2xl:max-w-28 @4xl:max-w-44",
    cell: (delivery) => <Destination delivery={delivery} icon={false} />,
    mobileCell: (delivery) => <Destination delivery={delivery} icon={false} wrap />,
  },
  { id: "amount", header: t("columns.amount"), numeric: true, cell: (delivery) => <Money francs={delivery.feeFrancs} /> },
  { id: "status", header: t("columns.status"), mobile: "badge", cell: (delivery) => <DeliveryStatus delivery={delivery} late="icon" />, mobileCell: (delivery) => <DeliveryStatus delivery={delivery} stacked /> },
  { id: "date", header: t("columns.date"), className: "whitespace-nowrap", cell: (delivery) => <span className="tabular-nums">{formatDayTime(delivery.createdAt, undefined, locale)}</span> },
  ];
}

/** Events of the day shown before « Voir toute la journée ». */
const DAY_EVENTS_SHOWN = 6;

export function CourierProfileContent({ id }: { id: string }) {
  const t = useTranslations("agency.courierProfile");
  const locale = useLocale();
  const query = useCourier(id);
  const agencyId = useAgencyId();
  const [intent, setIntent] = useState<CourierIntent | null>(null);
  // What is asked of one of his last deliveries, from its menu.
  const [deliveryIntent, setDeliveryIntent] = useState<DeliveryIntent | null>(null);
  const [documentOpen, setDocumentOpen] = useState(false);
  const [commissionOpen, setCommissionOpen] = useState(false);

  // Opened from "Vérifier les pièces": the documents are what the visitor came for.
  const ready = query.isSuccess;
  useEffect(() => {
    if (ready && window.location.hash === "#pieces") document.getElementById("pieces")?.scrollIntoView({ block: "start" });
  }, [ready]);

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

  if (!query.isSuccess) return <CourierProfileSkeleton />;

  const { courier, activity }: CourierDetail = query.data;
  const can = courierAbilities(courier);
  const vehicle = vehicleLabel(courier.vehicleType, locale);
  const VehicleIcon = VEHICLE_ICON[courier.vehicleType?.toLowerCase() ?? ""] ?? Bike;
  const identity = courier.documents?.find((document) => document.type === "id_card") ?? null;
  const history = `/agency/deliveries?courier=${encodeURIComponent(courier.userId)}`;
  const suspended = courier.activity === "suspended";

  const primary: PageAction | undefined = can.assign
    ? { label: t("actions.assign"), icon: Send, onSelect: () => setIntent({ kind: "assign", courier }) }
    : can.verify
      ? { label: t("actions.verify"), icon: ShieldCheck, onSelect: () => setIntent({ kind: "verify", courier }) }
      : can.activate
        ? { label: t("actions.activate"), icon: UserCheck, onSelect: () => setIntent({ kind: "activate", courier }) }
        : can.resume
          ? { label: t("actions.resume"), icon: CirclePlay, onSelect: () => setIntent({ kind: "resume", courier }) }
          : undefined;

  const secondaryActions: PageAction[] = [
    ...(courier.phone ? [{ label: t("actions.call"), icon: Phone, href: telHref(courier.phone) }, { label: t("actions.whatsapp"), icon: MessageCircle, href: whatsappHref(courier.phone) }] : []),
    { label: t("actions.history"), icon: History, href: history },
  ];
  const moreActions: PageAction[] = [
    { label: t("actions.edit"), icon: Pencil, href: `${LIST}/${courier.id}/edit` },
    ...(can.pause ? [{ label: t("actions.pause"), icon: CirclePause, onSelect: () => setIntent({ kind: "pause", courier }) }] : []),
    ...(can.resume && primary?.label !== t("actions.resume") ? [{ label: t("actions.resume"), icon: CirclePlay, onSelect: () => setIntent({ kind: "resume", courier }) }] : []),
    ...(can.suspend ? [{ label: t("actions.suspend"), icon: Ban, tone: "danger" as const, onSelect: () => setIntent({ kind: "suspend", courier }) }] : []),
  ];

  const personal: DescriptionItem[] = [
    { label: t("personal.name"), icon: User, value: courier.name },
    {
      label: t("personal.phone"),
      icon: Phone,
      value: courier.phone ? (
        <a href={telHref(courier.phone)} className="rounded-compact tabular-nums underline-offset-2 hover:underline">
          {courier.phone}
        </a>
      ) : (
        t("personal.notProvided")
      ),
    },
    ...(courier.email ? [{ label: t("personal.email"), icon: Mail, value: <span className="break-all">{courier.email}</span> }] : []),
    { label: t("personal.joined"), icon: CalendarDays, value: formatLongDate(courier.hiredAt ?? courier.createdAt, locale) },
    ...(courier.address || courier.quartier ? [{ label: t("personal.address"), icon: MapPin, value: courier.address ?? courier.quartier }] : []),
    {
      label: t("personal.identity"),
      icon: IdCard,
      value: identity ? (identity.number ? <span className="tabular-nums">{identity.number}</span> : t("personal.identitySent")) : t("personal.identityMissing"),
    },
    ...(courier.emergencyContactName || courier.emergencyContactPhone
      ? [{ label: t("personal.emergency"), icon: Siren, value: [courier.emergencyContactName, courier.emergencyContactPhone].filter(Boolean).join(" · ") }]
      : []),
  ];

  const vehicleItems: DescriptionItem[] = [
    { label: t("vehicle.type"), value: vehicle ?? t("personal.notProvided") },
    ...(courier.vehicleMake ? [{ label: t("vehicle.make"), value: courier.vehicleMake }] : []),
    ...(courier.vehicleColor ? [{ label: t("vehicle.color"), value: courier.vehicleColor }] : []),
    { label: t("vehicle.plate"), value: courier.vehiclePlate ? <span className="tabular-nums">{courier.vehiclePlate}</span> : t("personal.notProvidedF") },
    ...(courier.vehicleYear ? [{ label: t("vehicle.year"), value: <span className="tabular-nums">{courier.vehicleYear}</span> }] : []),
  ];

  const mission = activity?.mission ?? null;
  const position = activity?.lastPosition ?? null;
  const earnings = activity?.earnings ?? null;
  const rhythm = activity?.rhythm ?? null;
  const delivered30 = rhythm ? rhythm.byWeekday.reduce((sum, count) => sum + count, 0) : 0;

  return (
    <AgencyPage>
      <PageHeader
        title={courier.name}
        back={{ label: t("back"), href: LIST }}
        leading={<Avatar name={courier.name} size="xl" />}
        titleAddon={<StatusBadge domain="courierActivity" code={courier.activity} />}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {courier.employeeId && (
              <span>{t.rich("header.employeeId", { id: courier.employeeId, value: (chunks) => <span className="font-medium text-foreground tabular-nums">{chunks}</span> })}</span>
            )}
            <Badge tone={courier.kycVerified ? "success" : "warning"} icon={courier.kycVerified ? ShieldCheck : CircleAlert}>
              {courier.kycVerified ? t("header.kycVerified") : t("header.kycPending")}
            </Badge>
            {/* An account waiting for its documents was never opened: it is not « en pause », which the agency decides. */}
            <Badge tone={suspended ? "danger" : courier.isActive ? "success" : "neutral"} icon={suspended ? Ban : courier.isActive ? CircleCheck : CirclePause}>
              {suspended ? t("header.suspended") : courier.isActive ? t("header.active") : courier.activity === "to_verify" ? t("header.notActivated") : t("header.paused")}
            </Badge>
            {since(courier.hiredAt, undefined, locale) && <Badge icon={Clock}>{since(courier.hiredAt, undefined, locale)}</Badge>}
          </span>
        }
        primaryAction={primary}
        secondaryActions={secondaryActions}
        moreActions={moreActions}
      />

      {!activity && (
        <Alert tone="info" title={t("noActivity.title")}>
          {t("noActivity.body")}
        </Alert>
      )}

      <KpiRow columns={4} label={t("kpis.label")}>
        <Stat
          layout="figure"
          label={t("kpis.deliveries")}
          icon={Package}
          value={formatCount(courier.totalDeliveries, locale)}
          hint={activity ? t("kpis.thisMonth", { value: formatCount(activity.deliveriesThisMonth, locale) }) : undefined}
        />
        <Stat
          layout="figure"
          label={t("kpis.success")}
          icon={Star}
          value={courier.successRate === null ? "—" : formatRate(courier.successRate, locale)}
          hint={courier.successRate === null ? t("kpis.noDeliveryYet") : t("kpis.completed", { count: courier.completedDeliveries, formatted: formatCount(courier.completedDeliveries, locale) })}
        />
        <Stat
          layout="figure"
          label={t("kpis.averageTime")}
          icon={Timer}
          value={activity?.averageDeliveryMinutes === null || activity?.averageDeliveryMinutes === undefined ? "—" : formatDuration(activity.averageDeliveryMinutes)}
          hint={t("kpis.averageHint")}
        />
        <Stat
          layout="figure"
          label={t("kpis.revenue")}
          icon={HandCoins}
          value={activity ? <KpiMoney francs={activity.revenueTotalFrancs} /> : "—"}
          hint={activity ? t("kpis.thisMonth", { value: formatMoneyFromFrancs(activity.revenueThisMonthFrancs) }) : undefined}
        />
      </KpiRow>

      <div
        className={cn(
          "grid gap-4 [grid-template-areas:'mission''position''personal''vehicle''zone''earnings''recent''day''documents']",
          "md:grid-cols-2 md:[grid-template-areas:'mission_position''personal_vehicle''zone_earnings''recent_recent''day_documents']",
          "xl:grid-cols-3 xl:[grid-template-areas:'personal_mission_position''vehicle_zone_earnings''recent_recent_day''documents_documents_documents']",
        )}
      >
        <Panel title={t("mission.title")} className="[grid-area:mission]" actions={mission && <DeliveryStatus delivery={mission} />}>
          {mission ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2.5">
                  <span className={cn("flex size-8 items-center justify-center rounded-control", iconTileClass.brand)}>
                    <Package className="size-4" aria-hidden="true" />
                  </span>
                  <DeliveryLink delivery={mission} />
                </span>
                <Button asChild variant="outline" size="compact" trailingIcon={ArrowRight}>
                  <Link href={`/agency/deliveries/${mission.id}`}>{t("mission.see")}</Link>
                </Button>
              </div>
              <DescriptionList
                className="-my-2"
                items={[
                  {
                    label: t("mission.client"),
                    icon: User,
                    value: (
                      <span className="flex flex-col md:items-end">
                        <span>{mission.recipient.name ?? t("personal.notProvided")}</span>
                        {mission.recipient.phone && (
                          <a href={telHref(mission.recipient.phone)} className="rounded-compact text-meta text-foreground-muted tabular-nums underline-offset-2 hover:underline">
                            {mission.recipient.phone}
                          </a>
                        )}
                      </span>
                    ),
                  },
                  { label: t("mission.address"), icon: MapPin, value: [mission.recipient.address, mission.zone?.name ?? mission.recipient.city].filter(Boolean).join(", ") || t("personal.notProvidedF") },
                  ...(mission.eta ? [{ label: t("mission.eta"), icon: Clock, value: <span className="tabular-nums">{formatDayTime(mission.eta, undefined, locale)}</span> }] : []),
                ]}
              />
            </div>
          ) : (
            <div className="flex flex-col items-start gap-3">
              <Empty>{can.assign ? t("mission.availableEmpty") : t("mission.empty")}</Empty>
              {can.assign && (
                <Button size="compact" icon={Send} onClick={() => setIntent({ kind: "assign", courier })}>
                  {t("actions.assign")}
                </Button>
              )}
            </div>
          )}
        </Panel>

        <Panel
          title={t("position.title")}
          className="[grid-area:position]"
          actions={
            position && (
              <Button asChild variant="outline" size="compact" trailingIcon={ExternalLink}>
                <a href={mapsPointHref(position.lat, position.lng)} target="_blank" rel="noreferrer">
                  {t("position.openMap")}
                </a>
              </Button>
            )
          }
        >
          {position ? (
            <StaticMap
              lat={position.lat}
              lng={position.lng}
              label={t("position.mapLabel", { name: courier.name })}
              marker={
                <span className="flex size-10 items-center justify-center rounded-pill border-2 border-white bg-brand text-white shadow-overlay">
                  <VehicleIcon className="size-5" />
                </span>
              }
            >
              <p className="flex items-center gap-2 rounded-control bg-surface px-2.5 py-1.5 text-meta text-foreground shadow-raised">
                <Navigation className="size-3.5 shrink-0 text-info-icon" aria-hidden="true" />
                <span>
                  <span className="block font-medium">{relativeTime(position.recordedAt, undefined, locale) ?? t("position.sent")}</span>
                  {position.recordedAt && <span className="text-foreground-muted tabular-nums">{formatDayTime(position.recordedAt, undefined, locale)}</span>}
                </span>
              </p>
            </StaticMap>
          ) : (
            <Empty>{t("position.none")}</Empty>
          )}
        </Panel>

        <Panel
          title={t("personal.title")}
          className="[grid-area:personal]"
          actions={
            <Button asChild size="compact">
              <Link href={`${LIST}/${courier.id}/edit`}>{t("personal.edit")}</Link>
            </Button>
          }
        >
          <DescriptionList items={personal} className="-my-2" />
        </Panel>

        <Panel
          title={t("vehicle.title")}
          className="[grid-area:vehicle]"
          actions={
            <Button asChild size="compact">
              <Link href={`${LIST}/${courier.id}/edit`}>{t("personal.edit")}</Link>
            </Button>
          }
        >
          <div className="mb-2 flex items-center gap-3">
            <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-control", iconTileClass.brand)}>
              <VehicleIcon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-body font-semibold text-foreground">{[vehicle, courier.vehicleMake].filter(Boolean).join(" – ") || t("vehicle.none")}</p>
              {courier.vehiclePlate && <p className="text-meta text-foreground-muted tabular-nums">{courier.vehiclePlate}</p>}
            </div>
          </div>
          <DescriptionList items={vehicleItems} className="-mb-2" />
        </Panel>

        <Panel title={t("zone.title")} className="[grid-area:zone]">
          <DescriptionList
            className="-mt-2"
            items={[
              { label: t("zone.main"), icon: MapPin, value: courier.quartier ?? t("personal.notProvidedF") },
              ...(courier.branch ? [{ label: t("zone.branch"), icon: MapPin, value: courier.branch }] : []),
              {
                label: t("zone.hours"),
                icon: Clock,
                value:
                  rhythm && rhythm.firstHour !== null && rhythm.lastHour !== null ? (
                    <span className="tabular-nums">{t("zone.hoursRange", { from: String(rhythm.firstHour).padStart(2, "0"), to: String(rhythm.lastHour + 1).padStart(2, "0") })}</span>
                  ) : (
                    "—"
                  ),
              },
            ]}
          />
          <div className="mt-2 border-t border-border pt-3">
            <p className="flex items-center gap-2 text-label text-foreground-muted">
              <CalendarDays className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
              {t("zone.activeDays")}
            </p>
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t("zone.daysLabel")}>
              {WEEKDAYS.map((day, index) => {
                const active = (rhythm?.byWeekday[index] ?? 0) > 0;
                return (
                  <li key={day}>
                    <Badge tone={active ? "warning" : "neutral"} className={cn(!active && "text-foreground-muted")}>
                      {t(`weekdays.${day}`)}
                      <span className="sr-only">{active ? t("zone.dayActive") : t("zone.dayInactive")}</span>
                    </Badge>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-meta text-foreground-muted">
              {rhythm && delivered30 > 0
                ? t("zone.observed", { count: delivered30, formatted: formatCount(delivered30, locale), days: rhythm.windowDays })
                : t("zone.none")}
            </p>
          </div>
        </Panel>

        <Panel
          title={t("earnings.title")}
          className="[grid-area:earnings]"
          actions={
            earnings && (
              <Button size="compact" icon={Percent} onClick={() => setCommissionOpen(true)}>
                {t("earnings.editRate")}
              </Button>
            )
          }
        >
          {earnings ? (
            <>
              <DescriptionList
                className="-my-2"
                items={[
                  {
                    label: t("earnings.delivered"),
                    icon: HandCoins,
                    value: <Money equivalent={false} francs={earnings.thisMonth.revenueFrancs} className="font-semibold" />,
                  },
                  {
                    label: t("earnings.agencyShare"),
                    icon: Percent,
                    value: (
                      <span className="inline-flex flex-wrap items-center justify-end gap-2">
                        <Money equivalent={false} francs={earnings.thisMonth.agencyShareFrancs} />
                        <Badge>{formatRate(Math.round((100 - earnings.commissionRate) * 10) / 10, locale)}</Badge>
                      </span>
                    ),
                  },
                  {
                    label: t("earnings.courierShare"),
                    icon: User,
                    value: (
                      <span className="inline-flex flex-wrap items-center justify-end gap-2">
                        <Money equivalent={false} francs={earnings.thisMonth.courierShareFrancs} className="font-semibold text-success-fg" />
                        <Badge tone="success">{formatRate(earnings.commissionRate, locale)}</Badge>
                      </span>
                    ),
                  },
                  { label: t("earnings.lastMonth"), icon: CalendarDays, value: <Money equivalent={false} francs={earnings.lastMonth.revenueFrancs} /> },
                ]}
              />
              <p className="mt-3 text-meta text-foreground-muted">
                {earnings.rateIsOwn ? t("earnings.ownRate") : t("earnings.defaultRate")} {t("earnings.rateNote")}
              </p>
            </>
          ) : (
            <Empty>{t("earnings.none")}</Empty>
          )}
        </Panel>

        <DataTable
          className="[grid-area:recent]"
          caption={t("recent.title")}
          header={{
            title: t("recent.title"),
            actions: (
              <Button asChild variant="outline" size="compact" trailingIcon={ArrowRight}>
                <Link href={history}>{t("recent.seeAll")}</Link>
              </Button>
            ),
          }}
          columns={recentColumns(t, locale)}
          density="compact"
          rows={activity?.recentDeliveries ?? []}
          getRowId={(delivery) => delivery.id}
          rowActions={(delivery) => <DeliveryRowActions delivery={delivery} onIntent={setDeliveryIntent} menuOnly />}
          empty={{ icon: Package, title: t("recent.emptyTitle"), description: t("recent.emptyDescription") }}
        />

        <Panel title={t("day.title")} className="[grid-area:day]">
          <DayEvents events={activity?.todayEvents ?? []} />
        </Panel>

        <Panel
          title={t("documents.title")}
          icon={ShieldCheck}
          tone={courier.kycVerified ? "success" : "warning"}
          className="scroll-mt-4 [grid-area:documents]"
          actions={
            <>
              {can.verify && (
                <>
                  <Button size="compact" icon={ShieldX} onClick={() => setIntent({ kind: "reject", courier })}>
                    {t("documents.reject")}
                  </Button>
                  <Button size="compact" variant="primary" icon={ShieldCheck} onClick={() => setIntent({ kind: "verify", courier })}>
                    {t("documents.verify")}
                  </Button>
                </>
              )}
              <Button size="compact" icon={Plus} onClick={() => setDocumentOpen(true)}>
                {t("documents.add")}
              </Button>
            </>
          }
        >
          <div id="pieces">
            {courier.documents === null ? (
              <Empty>{t("documents.managerOnly")}</Empty>
            ) : courier.documents.length === 0 ? (
              <Empty>
                {courier.kycVerified
                  ? t("documents.emptyVerified")
                  : t("documents.emptyPending")}
              </Empty>
            ) : (
              <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {courier.documents.map((document) => {
                  const expiry = expiryOf(document, t, locale);
                  return (
                    <li key={document.id} className="flex min-w-0 items-start gap-3 rounded-control border border-border p-3">
                      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-control", iconTileClass.neutral)}>
                        <IdCard className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="text-body font-medium text-foreground">{documentLabel(document.type, locale)}</span>
                          <StatusBadge domain="kycDocument" code={document.status} />
                        </p>
                        {document.number && <p className="truncate text-meta text-foreground-muted tabular-nums">{t("documents.number", { number: document.number })}</p>}
                        {expiry && <p className={cn("text-meta", expiry.tone === "danger" ? "text-danger-fg" : expiry.tone === "warning" ? "text-warning-fg" : "text-foreground-muted")}>{expiry.text}</p>}
                        {/* Opened through the portal, behind the session: never by a link to the host of the API. */}
                        {document.file === "available" && agencyId && (
                          <a href={courierDocumentFilePath(agencyId, courier.id, document.id)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 rounded-compact text-meta font-medium text-primary underline-offset-2 hover:underline">
                            {t("documents.viewFile")}
                            <ExternalLink className="size-3" aria-hidden="true" />
                          </a>
                        )}
                        {/* The record outlived its file: said, instead of a link that would answer an error page. */}
                        {document.file === "missing" && <p className="mt-1 text-meta text-warning-fg">{t("documents.missing")}</p>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {courier.kycVerifiedAt && <p className="mt-3 text-meta text-foreground-muted">{t("documents.verifiedOn", { date: formatDay(courier.kycVerifiedAt, undefined, locale) })}</p>}
          </div>
        </Panel>
      </div>

      <CourierActionDialogs intent={intent} onClose={() => setIntent(null)} />
      <DeliveryActionDialogs intent={deliveryIntent} onClose={() => setDeliveryIntent(null)} />
      <AddDocumentDialog courier={courier} open={documentOpen} onOpenChange={setDocumentOpen} />
      {earnings && <CommissionDialog courier={courier} rate={earnings.commissionRate} own={earnings.rateIsOwn} open={commissionOpen} onOpenChange={setCommissionOpen} />}
    </AgencyPage>
  );
}

export function CourierProfileSkeleton() {
  const t = useTranslations("agency.courierProfile");
  return (
    <AgencyPage aria-busy>
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Skeleton className="h-5 w-40" />
      <div className="flex items-center gap-4">
        <Skeleton className="size-20 rounded-pill" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-5 w-80 max-w-full" />
        </div>
      </div>
      <KpiRow columns={4} label={t("loadingKpis")}>

        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-panel" />
        ))}
      </KpiRow>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-56 rounded-panel" />
        ))}
      </div>
    </AgencyPage>
  );
}
