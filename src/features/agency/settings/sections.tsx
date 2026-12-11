"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Bike, Car, Crown, MessageSquare, Package, Pencil, Plus, Star, Truck, Users } from "@/components/icons";
import { Alert, Badge, Button, EmptyState, ErrorState, FormField, Input, Skeleton, StatusBadge, Textarea, formatMoneyFromCents } from "@/design-system";
import { MethodIdentity } from "@/features/finance/components/bits";
import { useFinanceScope, useMethods, useSummary } from "@/features/finance/hooks";
import { FINANCE_SPACES, financePaths } from "@/features/finance/spaces";
import { isForbidden } from "@/features/finance/wording";
import { CountedTextarea, ImageField, PhoneInput, ReadOnlyValue, SecuritySection, SettingsForm, SettingsGroup, SettingsPanel, ToggleRow, describeSettingsFailure, useDraft } from "@/features/settings";
import {
  AGENCY_PASSWORD_FIELDS,
  changeAgencyPassword,
  fetchAgencyAccount,
  fetchAgencySecurity,
  fetchAgencyZones,
  revokeAgencySession,
  revokeOtherAgencySessions,
  saveAgencyAccount,
  saveAgencySettings,
  uploadAgencyLogo,
  type AgencySettingsModel,
} from "./api";

export const agencySettingsKey = (agencyId: string) => ["agency", agencyId, "settings", "v9"] as const;

// ── Mon agence ────────────────────────────────────────────────

interface AgencyValues {
  name: string;
  rccm: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  quartier: string;
  city: string;
}

const SERVER_FIELDS: Record<string, keyof AgencyValues> = {
  agencyName: "name",
  rccm: "rccm",
  description: "description",
  phonePrimary: "phone",
  email: "email",
  address: "address",
  quartier: "quartier",
  city: "city",
};

/** Frame 5 of the V9 mock-up: the identity of the agency, its contact, where it is, where it delivers. */
export function AgencyIdentitySection({ agencyId, model, onOpenZones }: { agencyId: string; model: AgencySettingsModel; onOpenZones: string }) {
  const t = useTranslations("agency.settings");
  const locale = useLocale();
  const client = useQueryClient();
  const draft = useDraft<AgencyValues>(
    { name: model.name, rccm: model.rccm, description: model.description, phone: model.phone, email: model.email, address: model.address, quartier: model.quartier, city: model.city },
    "agency-identity",
  );
  const zones = useQuery({ queryKey: ["agency", agencyId, "zones"], queryFn: () => fetchAgencyZones(agencyId), staleTime: 15_000 });
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const { values, set, errors } = draft;
  const locked = !model.canEditIdentity;

  const submit = async () => {
    if (lock.current) return;
    const local: Record<string, string> = {};
    if (values.name.trim().length < 2) local.name = t("identity.nameRequired");
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) local.email = t("identity.emailInvalid");
    if (values.phone && !/^\+?[0-9 ().-]{6,32}$/.test(values.phone.trim())) local.phone = t("identity.phoneInvalid");
    draft.setErrors(local);
    if (Object.keys(local).length > 0) return;

    lock.current = true;
    setSaving(true);
    try {
      await saveAgencySettings(agencyId, {
        // Name and registration are the owner's: a manager never sends them.
        ...(model.canEditIdentity ? { agencyName: values.name.trim(), rccm: values.rccm.trim() || null } : {}),
        description: values.description.trim() || null,
        email: values.email.trim() || null,
        phonePrimary: values.phone.trim() || null,
        address: values.address.trim() || null,
        quartier: values.quartier.trim() || null,
        city: values.city.trim() || null,
      });
      draft.accept(values);
      await client.invalidateQueries({ queryKey: agencySettingsKey(agencyId) });
      toast.success(t("identity.saved"));
    } catch (error) {
      const failure = describeSettingsFailure(error);
      const fields: Record<string, string> = {};
      for (const [field, message] of Object.entries(failure.fields)) {
        const mapped = SERVER_FIELDS[field];
        if (mapped) fields[mapped] = message;
      }
      draft.setErrors(fields);
      toast.error(failure.message);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  const initials = (model.name || "A")
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

  return (
    <SettingsForm
      title={t("identity.title")}
      description={t("identity.description")}
      dirty={draft.dirty}
      saving={saving}
      onSubmit={submit}
      onReset={draft.reset}
      submitLabel={t("save")}
      notice={
        locked ? (
          <Alert tone="info" title={t("identity.lockedTitle")}>
            {t("identity.lockedBody")}
          </Alert>
        ) : undefined
      }
    >
      <div className="grid min-w-0 gap-8 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <SettingsGroup title={t("identity.logo")}>
            <ImageField
              label={t("identity.logo")}
              url={model.logoUrl}
              placeholder={<span className="flex size-full items-center justify-center bg-primary text-section-title font-bold text-white">{initials}</span>}
              maxBytes={2 * 1024 * 1024}
              hint={t("identity.logoHint")}
              buttonLabel={t("identity.logoButton")}
              disabled={locked}
              disabledReason={t("identity.logoLocked")}
              onUpload={async (file) => {
                await uploadAgencyLogo(agencyId, file, locale);
                await client.invalidateQueries({ queryKey: agencySettingsKey(agencyId) });
                toast.success(t("identity.logoSaved"));
              }}
            />
          </SettingsGroup>
          <FormField label={t("identity.name")} required error={errors.name} disabled={locked}>
            <Input value={values.name} onChange={(event) => set("name", event.target.value)} maxLength={255} autoComplete="organization" />
          </FormField>
          <FormField label={t("identity.descriptionField")} error={errors.description}>
            <CountedTextarea value={values.description} onChange={(event) => set("description", event.target.value)} maxLength={500} rows={3} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("identity.phone")} error={errors.phone}>
              <PhoneInput value={values.phone} onChange={(event) => set("phone", event.target.value)} maxLength={32} />
            </FormField>
            <FormField label={t("identity.email")} error={errors.email}>
              <Input type="email" value={values.email} onChange={(event) => set("email", event.target.value)} maxLength={255} autoComplete="email" />
            </FormField>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <SettingsGroup title={t("identity.addressGroup")}>
            <FormField label={t("identity.address")} error={errors.address}>
              <Textarea value={values.address} onChange={(event) => set("address", event.target.value)} rows={2} maxLength={500} autoComplete="street-address" />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label={t("identity.quartier")} error={errors.quartier}>
                <Input value={values.quartier} onChange={(event) => set("quartier", event.target.value)} maxLength={100} />
              </FormField>
              <FormField label={t("identity.city")} error={errors.city}>
                <Input value={values.city} onChange={(event) => set("city", event.target.value)} maxLength={100} autoComplete="address-level2" />
              </FormField>
            </div>
          </SettingsGroup>

          <SettingsGroup title={t("identity.zones")} description={t("identity.zonesHint")}>
            {zones.isPending ? (
              <Skeleton className="h-8 w-full" />
            ) : zones.isError ? (
              <p className="text-meta text-foreground-muted">{t("identity.zonesFailed")}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {zones.data.zones.map((zone) => (
                  <Badge key={zone.id} tone={zone.atCheckout ? "info" : "neutral"}>
                    {zone.name}
                  </Badge>
                ))}
                <Button asChild variant="quiet" size="compact" icon={Plus}>
                  <Link href={onOpenZones}>{zones.data.zones.length === 0 ? t("identity.addZone") : t("identity.manageZones")}</Link>
                </Button>
              </div>
            )}
          </SettingsGroup>

          <SettingsGroup title={t("identity.registration")}>
            <FormField label={t("identity.rccm")} error={errors.rccm} disabled={locked} hint={t("identity.rccmHint")}>
              <Input value={values.rccm} onChange={(event) => set("rccm", event.target.value)} maxLength={255} spellCheck={false} />
            </FormField>
          </SettingsGroup>
        </div>
      </div>
    </SettingsForm>
  );
}

// ── Mon compte ────────────────────────────────────────────────

/** The person signed in, not the agency: changing it never touches the agency. */
export function AgencyAccountSection({ model }: { model: AgencySettingsModel }) {
  const t = useTranslations("agency.settings");
  const client = useQueryClient();
  const account = useQuery({ queryKey: ["partners", "settings", "profile"], queryFn: fetchAgencyAccount, staleTime: 30_000 });

  if (account.isPending) return <Skeleton className="h-72 w-full rounded-panel" />;
  if (account.isError) {
    return (
      <SettingsPanel title={t("account.title")}>
        <ErrorState title={t("account.unavailable")} description={describeSettingsFailure(account.error).message} onRetry={() => account.refetch()} retrying={account.isFetching} />
      </SettingsPanel>
    );
  }
  return <AccountForm account={account.data} role={model.isOwner ? t("account.owner") : t("account.manager")} onSaved={() => client.invalidateQueries({ queryKey: ["partners", "settings", "profile"] })} />;
}

function AccountForm({ account, role, onSaved }: { account: Awaited<ReturnType<typeof fetchAgencyAccount>>; role: string; onSaved: () => unknown }) {
  const t = useTranslations("agency.settings");
  const draft = useDraft({ firstName: account.firstName, lastName: account.lastName }, "agency-account");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const local: Record<string, string> = {};
    if (!draft.values.firstName.trim()) local.firstName = t("account.firstNameRequired");
    if (!draft.values.lastName.trim()) local.lastName = t("account.lastNameRequired");
    draft.setErrors(local);
    if (Object.keys(local).length > 0) return;
    setSaving(true);
    try {
      await saveAgencyAccount({ ...account, firstName: draft.values.firstName.trim(), lastName: draft.values.lastName.trim() });
      draft.accept(draft.values);
      await onSaved();
      toast.success(t("account.saved"));
    } catch (error) {
      const failure = describeSettingsFailure(error);
      draft.setErrors(failure.fields);
      toast.error(failure.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsForm title={t("account.title")} description={t("account.description")} dirty={draft.dirty} saving={saving} onSubmit={submit} onReset={draft.reset} submitLabel={t("save")}>
      <div className="grid gap-4 md:grid-cols-2">
        <FormField label={t("account.firstName")} required error={draft.errors.firstName}>
          <Input value={draft.values.firstName} onChange={(event) => draft.set("firstName", event.target.value)} autoComplete="given-name" maxLength={120} />
        </FormField>
        <FormField label={t("account.lastName")} required error={draft.errors.lastName}>
          <Input value={draft.values.lastName} onChange={(event) => draft.set("lastName", event.target.value)} autoComplete="family-name" maxLength={120} />
        </FormField>
        <FormField label={t("account.loginEmail")} hint={t("account.loginHint")}>
          <ReadOnlyValue value={account.email} locked />
        </FormField>
        <FormField label={t("account.loginPhone")} hint={t("account.loginHint")}>
          <ReadOnlyValue value={account.phone} locked />
        </FormField>
        <FormField label={t("account.role")}>
          <ReadOnlyValue value={role} locked />
        </FormField>
      </div>
    </SettingsForm>
  );
}

// ── Véhicules & Flotte ────────────────────────────────────────

type FleetType = "moto" | "velo" | "voiture" | "tricycle" | "a_pied" | "autre";

/** The icon of each type; its label is `settings.fleet.types.<type>`. */
const VEHICLE: Record<FleetType, typeof Bike> = { moto: Bike, velo: Bike, voiture: Car, tricycle: Truck, a_pied: Users, autre: Users };

const isFleetType = (type: string): type is FleetType => Object.hasOwn(VEHICLE, type);

export function FleetSection({ model }: { model: AgencySettingsModel }) {
  const t = useTranslations("agency.settings");
  const fleet = model.fleet;
  return (
    <SettingsPanel
      primary
      title={t("fleet.title")}
      description={t("fleet.description")}
      action={
        <Button asChild variant="secondary" size="compact" icon={Users}>
          <Link href="/agency/drivers">{t("fleet.seeCouriers")}</Link>
        </Button>
      }
    >
      {fleet.total === 0 ? (
        <EmptyState icon={Bike} title={t("fleet.emptyTitle")} description={t("fleet.emptyDescription")} />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-panel border border-border p-3">
              <dt className="text-meta text-foreground-muted">{t("fleet.couriers")}</dt>
              <dd className="text-kpi text-foreground tabular-nums">{fleet.total}</dd>
            </div>
            <div className="rounded-panel border border-border p-3">
              <dt className="text-meta text-foreground-muted">{t("fleet.ready")}</dt>
              <dd className="text-kpi text-foreground tabular-nums">{fleet.active}</dd>
            </div>
          </dl>
          <ul className="divide-y divide-border overflow-hidden rounded-panel border border-border">
            {fleet.by_type.map((row) => {
              const type = isFleetType(row.type) ? row.type : "autre";
              const Icon = VEHICLE[type];
              return (
                <li key={row.type} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-foreground-muted">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 text-body font-medium text-foreground">{t(`fleet.types.${type}`)}</span>
                  <span className="text-body text-foreground tabular-nums">{row.total}</span>
                  <Badge tone={row.active > 0 ? "success" : "neutral"}>{t("fleet.readyCount", { count: row.active })}</Badge>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="text-meta text-foreground-muted">
        {t("fleet.note")}
      </p>
    </SettingsPanel>
  );
}

// ── Paiements ─────────────────────────────────────────────────

export function AgencyPaymentsSection() {
  const t = useTranslations("agency.settings");
  const scope = useFinanceScope("agency");
  const methods = useMethods(scope);
  const summary = useSummary(scope);
  const paths = financePaths(FINANCE_SPACES.agency);

  if (methods.isError && isForbidden(methods.error)) {
    return (
      <SettingsPanel title={t("payments.title")} description={t("payments.description")}>
        <Alert tone="warning" title={t("payments.ownerOnlyTitle")}>
          {t("payments.ownerOnly")}
        </Alert>
      </SettingsPanel>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <SettingsPanel title={t("payments.methodsTitle")} description={t("payments.methodsDescription")}>
        {methods.isPending ? (
          <Skeleton className="h-[4.5rem] w-full rounded-panel" />
        ) : methods.isError ? (
          <ErrorState title={t("payments.methodsUnavailable")} description={describeSettingsFailure(methods.error).message} onRetry={() => methods.refetch()} retrying={methods.isFetching} />
        ) : (
          <div className="flex flex-col gap-3">
            {methods.data.map((method) => (
              <div key={method.id} className="flex flex-wrap items-center gap-3 rounded-panel border border-border p-3">
                <MethodIdentity method={method}>
                  {method.isDefault && (
                    <Badge tone="success" icon={Star}>
                      {t("payments.primary")}
                    </Badge>
                  )}
                  {method.state !== "verified" && <StatusBadge domain="payoutMethod" code={method.state} />}
                </MethodIdentity>
                <Button asChild variant="secondary" size="compact" icon={Pencil} className="w-full sm:w-auto">
                  <Link href={paths.methods}>{t("payments.edit")}</Link>
                </Button>
              </div>
            ))}
            <Link
              href={`${paths.methods}?ajouter=1`}
              className="flex min-h-touch items-center justify-center gap-2 rounded-panel border border-dashed border-border-strong text-label text-primary hover:bg-brand-subtle"
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("payments.addMethod")}
            </Link>
          </div>
        )}
      </SettingsPanel>
      <SettingsPanel title={t("payments.payoutTitle")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("payments.frequency")} hint={t("payments.frequencyHint")}>
            <ReadOnlyValue value={t("payments.onDemand")} locked />
          </FormField>
          <FormField label={t("payments.minimum")} hint={t("payments.minimumHint")}>
            {summary.isPending ? <Skeleton className="h-control w-full" /> : <ReadOnlyValue value={summary.data ? formatMoneyFromCents(summary.data.limits.min) : null} placeholder={t("payments.minimumUnavailable")} locked />}
          </FormField>
        </div>
        <Alert tone="info" title={t("payments.onRequestTitle")}>
          {t.rich("payments.onRequest", {
            link: (chunks) => (
              <Link href={paths.withdraw} className="font-medium underline underline-offset-2">
                {chunks}
              </Link>
            ),
          })}
        </Alert>
      </SettingsPanel>
    </div>
  );
}

// ── Notifications ─────────────────────────────────────────────

/** What the platform tells an agency, and how. Nothing here can be turned off: no preference is read. */
export function AgencyNotificationsSection() {
  const t = useTranslations("agency.settings");
  return (
    <SettingsPanel primary title={t("notifications.title")} description={t("notifications.description")}>
      <div className="divide-y divide-border">
        <ToggleRow
          icon={Package}
          title={t("notifications.newDelivery")}
          description={t("notifications.newDeliveryDescription")}
          checked
          lockedNote={t("notifications.newDeliveryNote")}
        />
        <ToggleRow
          icon={MessageSquare}
          title={t("notifications.newMessage")}
          description={t("notifications.newMessageDescription")}
          checked
          lockedNote={t("notifications.newMessageNote")}
        />
      </div>
      <Alert tone="info" title={t("notifications.channelsTitle")}>
        {t("notifications.channels")}
      </Alert>
    </SettingsPanel>
  );
}

// ── Sécurité ──────────────────────────────────────────────────

export function AgencySecuritySection() {
  const locale = useLocale();
  const client = useQueryClient();
  // The locale is in the key: the name given to an unknown device follows the language of the screen.
  const key = ["partners", "settings", "security", locale] as const;
  // One answer of the server, read twice: the sessions, and the date of the last change.
  const sessions = useQuery({ queryKey: key, queryFn: () => fetchAgencySecurity(locale), staleTime: 15_000, select: (data) => data.sessions });
  const changedAt = useQuery({ queryKey: key, queryFn: () => fetchAgencySecurity(locale), staleTime: 15_000, select: (data) => data.passwordChangedAt });
  return (
    <SecuritySection
      password={{
        changedAt: changedAt.data ?? null,
        fieldMap: AGENCY_PASSWORD_FIELDS,
        submit: async (values) => {
          await changeAgencyPassword(values);
          await client.invalidateQueries({ queryKey: key });
        },
      }}
      sessions={{ query: sessions, revoke: revokeAgencySession, revokeOthers: revokeOtherAgencySessions }}
    />
  );
}

// ── Mon abonnement ────────────────────────────────────────────

export function AgencySubscriptionSection() {
  const t = useTranslations("agency.settings");
  return (
    <SettingsPanel primary title={t("subscription.title")} description={t("subscription.description")}>
      <div className="flex flex-wrap items-center gap-3 rounded-panel border border-border p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-foreground-muted">
          <Crown className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold text-foreground">{t("subscription.standard")}</p>
          <p className="text-meta text-foreground-muted">{t("subscription.standardDescription")}</p>
        </div>
        <Badge tone="success">{t("subscription.active")}</Badge>
      </div>
      <Alert tone="info" title={t("subscription.noPaidTitle")}>
        {t("subscription.noPaid")}

      </Alert>
    </SettingsPanel>
  );
}

