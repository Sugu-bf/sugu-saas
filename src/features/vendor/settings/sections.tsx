"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { BarChart3, Calculator, Crown, ExternalLink, Facebook, Languages, MapPin, MessageCircle, Package, PackageCheck, PackageX, Truck } from "@/components/icons";
import { Alert, Badge, Button, DataTable, EmptyState, ErrorState, FormField, Input, Select, Skeleton, Switch, formatMoneyFromFrancs, asFrancs, type DataTableColumn } from "@/design-system";
import { api } from "@/lib/http/client";
import { env } from "@/lib/env";
import { LOCALE_META, type Locale } from "@/i18n/locales";
import { ClosingPanel, ReadOnlyValue, SecuritySection, SettingsForm, SettingsGroup, SettingsPanel, describeSettingsFailure, useDraft } from "@/features/settings";
import {
  VENDOR_DELETION_CHECK,
  VENDOR_EVENTS,
  VENDOR_PASSWORD_FIELDS,
  changeVendorPassword,
  deleteVendorAccount,
  revokeOtherVendorSessions,
  revokeVendorSession,
  saveLegal,
  saveNotifications,
  saveTimezone,
  type NotificationMatrix,
  type VendorChannel,
  type VendorSettingsModel,
} from "./api";
import { useVendorSessions, vendorSettingsKeys } from "./hooks";

const marketplace = () => env.NEXT_PUBLIC_MARKETPLACE_URL.replace(/\/+$/, "");

// ── Livraison ─────────────────────────────────────────────────

const shippingSchema = z.object({
  data: z.object({
    partners: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        rates: z.array(z.object({ id: z.string(), zone_name: z.string().nullish(), flat_amount: z.number(), cod_supported: z.boolean().nullish() })),
      }),
    ),
  }),
});

interface OfferRow {
  id: string;
  agency: string;
  zones: string[];
  from: number;
  to: number;
  cod: boolean;
}

/**
 * What the buyers of the shop are offered at the checkout, read where the
 * checkout reads it. The seller does not set prices or delays: the agency
 * the buyer chooses does.
 */
export function DeliverySection({ model }: { model: VendorSettingsModel }) {
  const t = useTranslations("vendor.settings.delivery");
  const offers = useQuery({
    queryKey: ["checkout", "shipping-options", "BF"],
    queryFn: async () => shippingSchema.parse(await api.get<unknown>("checkout/shipping-options", { params: { country_code: "BF" } })).data.partners,
    staleTime: 5 * 60_000,
  });

  const rows: OfferRow[] = (offers.data ?? [])
    .filter((partner) => partner.rates.length > 0)
    .map((partner) => {
      const amounts = partner.rates.map((rate) => rate.flat_amount);
      return {
        id: partner.id,
        agency: partner.name,
        zones: [...new Set(partner.rates.map((rate) => rate.zone_name).filter((name): name is string => Boolean(name)))],
        from: Math.min(...amounts),
        to: Math.max(...amounts),
        cod: partner.rates.some((rate) => rate.cod_supported),
      };
    });

  const columns: DataTableColumn<OfferRow>[] = [
    { id: "agency", header: t("columns.agency"), mobile: "title", cell: (row) => <span className="font-medium text-foreground">{row.agency}</span> },
    { id: "zones", header: t("columns.zones"), mobile: "subtitle", cell: (row) => <span className="line-clamp-2">{row.zones.join(", ") || "—"}</span> },
    {
      id: "price",
      header: t("columns.price"),
      numeric: true,
      mobile: "field",
      cell: (row) => (row.from === row.to ? formatMoneyFromFrancs(asFrancs(row.from)) : t("priceRange", { from: formatMoneyFromFrancs(asFrancs(row.from)), to: formatMoneyFromFrancs(asFrancs(row.to)) })),
    },
    { id: "cod", header: t("columns.cod"), mobile: "badge", cell: (row) => <Badge tone={row.cod ? "success" : "neutral"}>{row.cod ? t("codAccepted") : t("codNo")}</Badge> },
  ];

  const address = [model.contact.street, model.contact.city].filter(Boolean).join(", ");

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <SettingsPanel title={t("title")} description={t("description")}>
        <SettingsGroup title={t("pickupTitle")} description={t("pickupDescription")}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <ReadOnlyValue value={address} placeholder={t("addressMissing")} />
            </div>
            <Button asChild variant="secondary" size="compact" icon={MapPin}>
              <Link href="?section=profile">{t("editInProfile")}</Link>
            </Button>
          </div>
          {!address && <Alert tone="warning" title={t("addAddressTitle")}>{t("addAddressBody")}</Alert>}
        </SettingsGroup>
        <Alert tone="info" title={t("agencyRatesTitle")}>
          {t("agencyRatesBody")}
        </Alert>
      </SettingsPanel>

      <SettingsPanel title={t("agenciesTitle")} description={t("agenciesDescription")}>
        {offers.isPending ? (
          <Skeleton className="h-40 w-full rounded-panel" />
        ) : offers.isError ? (
          <ErrorState title={t("agenciesUnavailable")} description={describeSettingsFailure(offers.error).message} onRetry={() => offers.refetch()} retrying={offers.isFetching} />
        ) : rows.length === 0 ? (
          <EmptyState icon={Truck} title={t("noAgencyTitle")} description={t("noAgencyDescription")} />
        ) : (
          <DataTable columns={columns} rows={rows} getRowId={(row) => row.id} caption={t("caption")} empty={{ title: t("noAgencyTitle"), icon: Truck }} />
        )}
      </SettingsPanel>
    </div>
  );
}

// ── Notifications ─────────────────────────────────────────────

// Label and "off" sentence: `vendor.settings.notifications.channels.<key>` and `.off.<key>`.
const CHANNELS: { key: Exclude<VendorChannel, "app">; reachable: (r: VendorSettingsModel["notifications"]["reachable"]) => boolean }[] = [
  { key: "email", reachable: (r) => r.email },
  { key: "push", reachable: (r) => r.push },
  { key: "whatsapp", reachable: (r) => r.whatsapp },
];

const EVENT_ICONS = { new_order: Package, order_shipped: Truck, order_delivered: PackageCheck, order_cancelled: PackageX, low_stock: BarChart3, product_translated: Languages } as const;

function toMatrix(model: VendorSettingsModel): NotificationMatrix {
  const matrix: NotificationMatrix = {};
  for (const event of VENDOR_EVENTS) {
    const effective = model.notifications.effective[event.key] ?? {};
    matrix[event.key] = Object.fromEntries(event.channels.map((channel) => [channel, effective[channel] ?? true]));
  }
  return matrix;
}

export function NotificationsSection({ model }: { model: VendorSettingsModel }) {
  const t = useTranslations("vendor.settings.notifications");
  const client = useQueryClient();
  const draft = useDraft(toMatrix(model), "vendor-notifications");
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const reachable = model.notifications.reachable;

  const toggle = (event: string, channel: VendorChannel, value: boolean) => draft.set(event, { ...draft.values[event], [channel]: value });

  const submit = async () => {
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    try {
      await saveNotifications(draft.values);
      draft.accept(draft.values);
      await client.invalidateQueries({ queryKey: vendorSettingsKeys.settings(), exact: true });
      toast.success(t("saved"));
    } catch (error) {
      toast.error(describeSettingsFailure(error).message);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  return (
    <SettingsForm
      title={t("title")}
      description={t("description")}
      dirty={draft.dirty}
      saving={saving}
      onSubmit={submit}
      onReset={draft.reset}
    >
      <SettingsGroup title={t("channelsTitle")}>
        <ul className="grid gap-2 sm:grid-cols-3">
          {CHANNELS.map((channel) => (
            <li key={channel.key} className="flex flex-col gap-1 rounded-control border border-border px-3 py-2.5">
              <span className="flex items-center justify-between gap-2 text-body font-medium text-foreground">
                {t(`channels.${channel.key}`)}
                <Badge tone={channel.reachable(reachable) ? "success" : "neutral"}>{channel.reachable(reachable) ? t("available") : t("unavailable")}</Badge>
              </span>
              {!channel.reachable(reachable) && <span className="text-meta text-foreground-muted">{t(`off.${channel.key}`)}</span>}
            </li>
          ))}
        </ul>
        <p className="text-meta text-foreground-muted">{t("noSms")}</p>
      </SettingsGroup>

      <SettingsGroup title={t("eventsTitle")}>
        <div className="overflow-hidden rounded-panel border border-border">
          <table className="w-full text-body">
            <caption className="sr-only">{t("caption")}</caption>
            <thead className="hidden bg-surface-subtle text-left text-label text-foreground-muted md:table-header-group">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  {t("eventColumn")}
                </th>
                {CHANNELS.map((channel) => (
                  <th key={channel.key} scope="col" className="w-28 px-2 py-2.5 text-center font-medium">
                    {t(`channels.${channel.key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {VENDOR_EVENTS.map((event) => {
                const Icon = EVENT_ICONS[event.key];
                const row = draft.values[event.key] ?? {};
                const label = t(`events.${event.key}.label`);
                return (
                  <tr key={event.key} className="flex flex-col gap-2 px-4 py-3 md:table-row md:p-0">
                    <th scope="row" className="text-left font-normal md:px-4 md:py-3">
                      <span className="flex items-start gap-3">
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-foreground-muted">
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-medium text-foreground">{label}</span>
                          <span className="block text-meta text-foreground-muted">{t(`events.${event.key}.description`)}</span>
                        </span>
                      </span>
                    </th>
                    {(event.channels as readonly VendorChannel[]).includes("app") ? (
                      <td colSpan={3} className="md:px-2 md:py-3">
                        <label className="flex items-center justify-between gap-3 md:justify-center">
                          <span className="text-meta text-foreground-muted">{t("inProSpace")}</span>
                          <Switch checked={row.app ?? true} onCheckedChange={(value) => toggle(event.key, "app", value)} aria-label={t("inProSpaceLabel", { event: label })} />
                        </label>
                      </td>
                    ) : (
                      CHANNELS.map((channel) => {
                        const offered = (event.channels as readonly VendorChannel[]).includes(channel.key);
                        const channelLabel = t(`channels.${channel.key}`);
                        return (
                          <td key={channel.key} className="md:px-2 md:py-3 md:text-center">
                            {offered ? (
                              <label className="flex items-center justify-between gap-3 md:justify-center">
                                <span className="text-meta text-foreground-muted md:sr-only">{channelLabel}</span>
                                <Switch checked={row[channel.key] ?? true} onCheckedChange={(value) => toggle(event.key, channel.key, value)} aria-label={t("byChannel", { event: label, channel: channelLabel })} />
                              </label>
                            ) : (
                              <span className="hidden text-meta text-foreground-subtle md:inline" aria-label={t("notByChannel", { channel: channelLabel })}>
                                —
                              </span>
                            )}
                          </td>
                        );
                      })
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SettingsGroup>
    </SettingsForm>
  );
}

// ── Sécurité ──────────────────────────────────────────────────

export function SecuritySettings({ model }: { model: VendorSettingsModel }) {
  const sessions = useVendorSessions();
  const client = useQueryClient();
  return (
    <SecuritySection
      password={{
        changedAt: model.passwordChangedAt,
        fieldMap: VENDOR_PASSWORD_FIELDS,
        submit: async (values) => {
          await changeVendorPassword(values);
          await client.invalidateQueries({ queryKey: vendorSettingsKeys.settings() });
        },
      }}
      sessions={{ query: sessions, revoke: revokeVendorSession, revokeOthers: revokeOtherVendorSessions }}
    />
  );
}

// ── Intégrations ──────────────────────────────────────────────

// Name and description: `vendor.settings.integrations.items.<key>`.
const INTEGRATIONS = [
  { key: "whatsapp", icon: MessageCircle },
  { key: "analytics", icon: BarChart3 },
  { key: "pixel", icon: Facebook },
  { key: "accounting", icon: Calculator },
] as const;

export function IntegrationsSection() {
  const t = useTranslations("vendor.settings.integrations");
  return (
    <SettingsPanel primary title={t("title")} description={t("description")}>
      <ul className="divide-y divide-border overflow-hidden rounded-panel border border-border">
        {INTEGRATIONS.map(({ key, icon: Icon }) => (
          <li key={key} className="flex items-center gap-3 px-4 py-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-foreground-muted">
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-body font-medium text-foreground">{t(`items.${key}.name`)}</span>
              <span className="block text-meta text-foreground-muted">{t(`items.${key}.description`)}</span>
            </span>
            <Badge tone="neutral">{t("soon")}</Badge>
          </li>
        ))}
      </ul>
      <p className="text-meta text-foreground-muted">{t("none")}</p>
    </SettingsPanel>
  );
}

// ── Préférences d'affichage ───────────────────────────────────

const TIMEZONES = [
  { value: "Africa/Ouagadougou", label: "Ouagadougou (GMT)" },
  { value: "Africa/Abidjan", label: "Abidjan (GMT)" },
  { value: "Africa/Bamako", label: "Bamako (GMT)" },
  { value: "Africa/Dakar", label: "Dakar (GMT)" },
  { value: "Africa/Lome", label: "Lomé (GMT)" },
  { value: "Africa/Niamey", label: "Niamey (GMT+1)" },
  { value: "Africa/Lagos", label: "Lagos (GMT+1)" },
];

export function DisplaySection({ model }: { model: VendorSettingsModel }) {
  const t = useTranslations("vendor.settings.display");
  const locale = useLocale() as Locale;
  const client = useQueryClient();
  const draft = useDraft({ timezone: model.timezone }, "vendor-display");
  const [saving, setSaving] = useState(false);
  const known = TIMEZONES.some((zone) => zone.value === draft.values.timezone);

  const submit = async () => {
    setSaving(true);
    try {
      await saveTimezone(draft.values.timezone);
      draft.accept(draft.values);
      await client.invalidateQueries({ queryKey: vendorSettingsKeys.settings(), exact: true });
      toast.success(t("saved"));
    } catch (error) {
      toast.error(describeSettingsFailure(error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsForm title={t("title")} description={t("description")} dirty={draft.dirty} saving={saving} onSubmit={submit} onReset={draft.reset}>
      <div className="grid gap-4 md:grid-cols-2">
        <FormField label={t("timezone")} hint={t("timezoneHint")}>
          <Select
            value={draft.values.timezone}
            onChange={(event) => draft.set("timezone", event.target.value)}
            options={[...TIMEZONES, ...(known ? [] : [{ value: draft.values.timezone, label: draft.values.timezone }])]}
          />
        </FormField>
        <FormField label={t("language")}>
          <ReadOnlyValue value={LOCALE_META[locale].label} locked />
        </FormField>
        <FormField label={t("currency")}>
          <ReadOnlyValue value={t("currencyValue")} locked />
        </FormField>
        <FormField label={t("format")}>
          <ReadOnlyValue value={t("formatValue")} locked />
        </FormField>
      </div>
      <p className="text-meta text-foreground-muted">{t("note")}</p>
    </SettingsForm>
  );
}

// ── Mon abonnement ────────────────────────────────────────────

export function SubscriptionSection() {
  const t = useTranslations("vendor.settings.subscription");
  return (
    <SettingsPanel primary title={t("title")} description={t("description")}>
      <div className="flex flex-wrap items-center gap-3 rounded-panel border border-border p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-foreground-muted">
          <Crown className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold text-foreground">{t("plan")}</p>
          <p className="text-meta text-foreground-muted">{t("planBody")}</p>
        </div>
        <Badge tone="success">{t("active")}</Badge>
      </div>
      <Alert tone="info" title={t("noPaidTitle")}>
        {t("noPaidBody")}
      </Alert>
    </SettingsPanel>
  );
}

// ── Mentions légales ──────────────────────────────────────────

// Labels: `vendor.settings.legal.statuses.<value>`.
const LEGAL_STATUSES = ["Individual", "EI", "SARL", "SARLU", "SA", "SAS", "GIE", "Cooperative", "Association"] as const;

// Titles: `vendor.settings.legal.texts.<key>`.
const PLATFORM_TEXTS = [
  { key: "terms", path: "/conditions-generales" },
  { key: "privacy", path: "/politique-de-confidentialite" },
  { key: "delivery", path: "/politique-livraison-retours" },
  { key: "antiFraud", path: "/politique-anti-fraude" },
] as const;

export function LegalSection({ model }: { model: VendorSettingsModel }) {
  const t = useTranslations("vendor.settings.legal");
  const client = useQueryClient();
  const draft = useDraft(model.legal, "vendor-legal");
  const [saving, setSaving] = useState(false);
  const { values, set, errors } = draft;
  const knownStatus = !values.legalStatus || (LEGAL_STATUSES as readonly string[]).includes(values.legalStatus);

  const submit = async () => {
    setSaving(true);
    try {
      await saveLegal(values);
      draft.accept(values);
      await client.invalidateQueries({ queryKey: vendorSettingsKeys.settings(), exact: true });
      toast.success(t("saved"));
    } catch (error) {
      const failure = describeSettingsFailure(error);
      draft.setErrors(failure.fields);
      toast.error(failure.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <SettingsForm
        title={t("title")}
        description={t("description")}
        dirty={draft.dirty}
        saving={saving}
        onSubmit={submit}
        onReset={draft.reset}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label={t("businessName")} error={errors.businessName} hint={t("businessNameHint")}>
            <Input value={values.businessName} onChange={(event) => set("businessName", event.target.value)} maxLength={255} />
          </FormField>
          <FormField label={t("legalStatus")} error={errors.legalStatus}>
            <Select
              value={values.legalStatus}
              onChange={(event) => set("legalStatus", event.target.value)}
              placeholder={t("notProvided")}
              options={[...LEGAL_STATUSES.map((status) => ({ value: status, label: t(`statuses.${status}`) })), ...(knownStatus ? [] : [{ value: values.legalStatus, label: values.legalStatus }])]}
            />
          </FormField>
          <FormField label={t("rccm")} error={errors.rccm} hint={t("rccmHint")}>
            <Input value={values.rccm} onChange={(event) => set("rccm", event.target.value)} maxLength={50} spellCheck={false} />
          </FormField>
          <FormField label={t("taxId")} error={errors.taxId} hint={t("taxIdHint")}>
            <Input value={values.taxId} onChange={(event) => set("taxId", event.target.value)} maxLength={50} spellCheck={false} />
          </FormField>
          {(model.legal.ninea || values.ninea) && (
            <FormField label={t("ninea")} error={errors.ninea}>
              <Input value={values.ninea} onChange={(event) => set("ninea", event.target.value)} maxLength={50} spellCheck={false} />
            </FormField>
          )}
        </div>
        <p className="text-meta text-foreground-muted">{t("disclaimer")}</p>
      </SettingsForm>

      <SettingsPanel title={t("platformTitle")} description={t("platformDescription")}>
        <ul className="divide-y divide-border overflow-hidden rounded-panel border border-border">
          {PLATFORM_TEXTS.map((text) => (
            <li key={text.path}>
              <a href={`${marketplace()}${text.path}`} target="_blank" rel="noreferrer" className="flex min-h-touch items-center justify-between gap-3 px-4 py-3 text-body text-foreground hover:bg-surface-subtle">
                {t(`texts.${text.key}`)}
                <ExternalLink className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </SettingsPanel>
    </div>
  );
}

// ── Supprimer le compte ───────────────────────────────────────

export function CloseVendorAccount() {
  const t = useTranslations("vendor.settings.delete.consequences");
  return (
    <ClosingPanel
      checkPath={VENDOR_DELETION_CHECK}
      submit={deleteVendorAccount}
      consequences={[
        t("shop"),
        t("login"),
        t("records"),
      ]}
    />
  );
}

