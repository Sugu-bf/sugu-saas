"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Bell, Bike, Car, FileCheck2, Lock, Mail, MessageSquare, Package, RefreshCw, ShieldCheck, Trash2, Truck, User } from "@/components/icons";
import { Alert, Button, Card, ErrorState, FormField, Input, Select, Textarea } from "@/design-system";
import { queryKeys } from "@/lib/query/keys";
import type { DriverT } from "../i18n";
import {
  ClosingPanel,
  PhoneInput,
  ReadOnlyValue,
  SecuritySection,
  SettingsForm,
  SettingsFrame,
  SettingsPanel,
  ToggleRow,
  describeSettingsFailure,
  describeSettingsLoadFailure,
  useDraft,
  type AccountSession,
  type SettingsSection,
} from "@/features/settings";
import { SettingsLoading } from "@/features/vendor/settings/screen";
import {
  DRIVER_DELETION_CHECK,
  DRIVER_PASSWORD_FIELDS,
  VEHICLE_TYPES,
  changeDriverPassword,
  deleteDriverAccount,
  fetchDriverSettings,
  revokeDriverSession,
  revokeOtherDriverSessions,
  saveDriverProfile,
  saveDriverVehicle,
  saveMissionEmail,
  type DriverSettingsModel,
} from "./api";

// `/driver/settings`: the five sections of a courier's settings (V9),
// after frames 9 to 12 of the mock-up. The documents (KYC) keep their
// own screen; the profile leads to it.

type DriverSection = "profile" | "vehicle" | "notifications" | "security" | "delete";

export const driverSections = (t: DriverT): SettingsSection<DriverSection>[] => [
  { key: "profile", label: t("settings.sections.profile"), icon: User },
  { key: "vehicle", label: t("settings.sections.vehicle"), icon: Bike },
  { key: "notifications", label: t("settings.sections.notifications"), icon: Bell },
  { key: "security", label: t("settings.sections.security"), icon: ShieldCheck },
  { key: "delete", label: t("settings.sections.delete"), icon: Trash2, danger: true },
];

const settingsKey = () => queryKeys.driver.settings();

export function DriverSettingsScreen() {
  const t = useTranslations("driver");
  const settings = useQuery({ queryKey: settingsKey(), queryFn: fetchDriverSettings, staleTime: 30_000 });
  return (
    <SettingsFrame
      description={t("settings.description")}
      sections={driverSections(t)}
      render={(key) => {
        if (key === "delete") return <CloseDriverAccount />;
        if (settings.isPending) return <SettingsLoading />;
        if (settings.isError) {
          return (
            <Card>
              <ErrorState title={t("settings.unavailable")} description={describeSettingsLoadFailure(settings.error)} onRetry={() => settings.refetch()} retrying={settings.isFetching} />
            </Card>
          );
        }
        const model = settings.data;
        switch (key) {
          case "profile":
            return <DriverProfileSection model={model} />;
          case "vehicle":
            return <DriverVehicleSection model={model} />;
          case "notifications":
            return <DriverNotificationsSection model={model} />;
          case "security":
            return <DriverSecuritySection model={model} />;
        }
      }}
    />
  );
}

function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: settingsKey() });
}

/** Field errors of the server, under the names of the form. */
function mapFields(fields: Record<string, string>, names: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(fields).flatMap(([field, message]) => (names[field] ? [[names[field], message]] : [])));
}

// ── Mon profil ────────────────────────────────────────────────

function DriverProfileSection({ model }: { model: DriverSettingsModel }) {
  const t = useTranslations("driver");
  const refresh = useRefresh();
  const locked = model.locks.identity;
  const draft = useDraft(
    { firstName: model.profile.firstName, lastName: model.profile.lastName, phone: model.profile.phone, address: model.profile.address, quarter: model.profile.quarter, city: model.profile.city },
    "driver-profile",
  );
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const { values, set, errors } = draft;
  const initials = `${model.profile.firstName.charAt(0)}${model.profile.lastName.charAt(0)}`.toUpperCase() || "?";

  const submit = async () => {
    if (lock.current) return;
    const local: Record<string, string> = {};
    if (!locked) {
      if (!values.firstName.trim()) local.firstName = t("settings.profile.firstNameRequired");
      if (!values.lastName.trim()) local.lastName = t("settings.profile.lastNameRequired");
      if (values.phone && !/^\+?[0-9 ().-]{6,25}$/.test(values.phone.trim())) local.phone = t("settings.profile.phoneInvalid");
    }
    draft.setErrors(local);
    if (Object.keys(local).length > 0) return;
    lock.current = true;
    setSaving(true);
    try {
      await saveDriverProfile({ ...values, firstName: values.firstName.trim(), lastName: values.lastName.trim(), phone: values.phone.trim() }, locked);
      draft.accept(values);
      await refresh();
      toast.success(t("settings.profile.saved"));
    } catch (error) {
      const failure = describeSettingsFailure(error);
      draft.setErrors(mapFields(failure.fields, { first_name: "firstName", last_name: "lastName", phone: "phone", full_address: "address", quarter: "quarter", city: "city" }));
      toast.error(failure.message);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  return (
    <SettingsForm title={t("settings.profile.title")} description={t("settings.profile.description")} dirty={draft.dirty} saving={saving} onSubmit={submit} onReset={draft.reset} submitLabel={t("settings.save")}>
      <div className="grid min-w-0 gap-8 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center gap-4">
            <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-pill border border-border bg-surface-subtle text-section-title font-bold text-foreground">
              {model.profile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- the photo comes from the media server, sized by the frame
                <img src={model.profile.avatarUrl} alt={t("settings.profile.photoAlt")} className="size-full object-cover" />
              ) : (
                initials
              )}
            </span>
            <p className="text-meta text-foreground-muted">{t("settings.profile.photoNote")}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("settings.profile.firstName")} required={!locked} error={errors.firstName} disabled={locked}>
              <Input value={values.firstName} onChange={(event) => set("firstName", event.target.value)} autoComplete="given-name" maxLength={100} />
            </FormField>
            <FormField label={t("settings.profile.lastName")} required={!locked} error={errors.lastName} disabled={locked}>
              <Input value={values.lastName} onChange={(event) => set("lastName", event.target.value)} autoComplete="family-name" maxLength={100} />
            </FormField>
          </div>
          <FormField label={t("settings.profile.phone")} error={errors.phone} disabled={locked}>
            <PhoneInput value={values.phone} onChange={(event) => set("phone", event.target.value)} maxLength={25} />
          </FormField>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <FormField label={t("settings.profile.email")} hint={t("settings.profile.emailHint")}>
            <ReadOnlyValue value={model.profile.email} locked />
          </FormField>
          <FormField label={t("settings.profile.address")} error={errors.address}>
            <Textarea value={values.address} onChange={(event) => set("address", event.target.value)} rows={2} maxLength={255} autoComplete="street-address" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("settings.profile.quarter")} error={errors.quarter}>
              <Input value={values.quarter} onChange={(event) => set("quarter", event.target.value)} maxLength={100} />
            </FormField>
            <FormField label={t("settings.profile.city")} error={errors.city}>
              <Input value={values.city} onChange={(event) => set("city", event.target.value)} maxLength={100} autoComplete="address-level2" />
            </FormField>
          </div>
          <Alert tone="info" title={locked ? t("settings.profile.lockedTitle") : t("settings.profile.openTitle")}>
            {locked ? t("settings.profile.lockedBody") : t("settings.profile.openBody")}
          </Alert>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-border p-3">
        <span className="flex min-w-0 items-center gap-3">
          <FileCheck2 className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block text-body font-medium text-foreground">{t("settings.profile.file")}</span>
            <span className="block text-meta text-foreground-muted">
              {model.kyc.canDeliver ? t("settings.profile.fileApproved") : t("settings.profile.fileProgress", { submitted: model.kyc.submitted, required: model.kyc.required })}
            </span>
          </span>
        </span>
        <Button asChild variant="secondary" size="compact">
          <Link href="/driver/documents">{t("settings.profile.seeDocuments")}</Link>
        </Button>
      </div>
    </SettingsForm>
  );
}

// ── Véhicule ──────────────────────────────────────────────────

const VEHICLE_ICONS: Record<string, typeof Bike> = { moto: Bike, velo: Bike, voiture: Car, tricycle: Truck };

function DriverVehicleSection({ model }: { model: DriverSettingsModel }) {
  const t = useTranslations("driver");
  const refresh = useRefresh();
  const locked = model.locks.vehicle;
  const draft = useDraft({ type: model.vehicle.type || "moto", brand: model.vehicle.brand, model: model.vehicle.model, plate: model.vehicle.plate }, "driver-vehicle");
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const { values, set, errors } = draft;
  const Icon = VEHICLE_ICONS[values.type] ?? Bike;
  const knownType = (VEHICLE_TYPES as string[]).includes(values.type);
  const vehicleOptions = VEHICLE_TYPES.map((type) => ({ value: type, label: t(`vehicle.${type}`) }));

  const submit = async () => {
    if (lock.current) return;
    const local: Record<string, string> = {};
    if (!locked && !values.type) local.type = t("settings.vehicle.typeRequired");
    draft.setErrors(local);
    if (Object.keys(local).length > 0) return;
    lock.current = true;
    setSaving(true);
    try {
      await saveDriverVehicle({ ...values, plate: values.plate.trim().toUpperCase(), brand: values.brand.trim(), model: values.model.trim() }, locked);
      draft.accept({ ...values, plate: values.plate.trim().toUpperCase() });
      await refresh();
      toast.success(t("settings.vehicle.saved"));
    } catch (error) {
      const failure = describeSettingsFailure(error);
      draft.setErrors(mapFields(failure.fields, { type: "type", brand: "brand", model: "model", license_plate: "plate" }));
      toast.error(failure.message);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  return (
    <SettingsForm title={t("settings.vehicle.title")} description={t("settings.vehicle.description")} dirty={draft.dirty} saving={saving} onSubmit={submit} onReset={draft.reset} submitLabel={t("settings.save")}>
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <FormField label={t("settings.vehicle.type")} required={!locked} error={errors.type} disabled={locked}>
            <Select value={values.type} onChange={(event) => set("type", event.target.value)} options={[...vehicleOptions, ...(knownType ? [] : [{ value: values.type, label: values.type }])]} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("settings.vehicle.brand")} error={errors.brand}>
              <Input value={values.brand} onChange={(event) => set("brand", event.target.value)} maxLength={100} placeholder={t("settings.vehicle.brandPlaceholder")} />
            </FormField>
            <FormField label={t("settings.vehicle.model")} error={errors.model}>
              <Input value={values.model} onChange={(event) => set("model", event.target.value)} maxLength={100} placeholder={t("settings.vehicle.modelPlaceholder")} />
            </FormField>
          </div>
          <FormField label={t("settings.vehicle.plate")} error={errors.plate} disabled={locked}>
            <Input value={values.plate} onChange={(event) => set("plate", event.target.value.toUpperCase())} maxLength={30} spellCheck={false} autoCapitalize="characters" className="tabular-nums" />
          </FormField>
        </div>
        <div className="order-first flex min-w-0 flex-col gap-4 xl:order-none">
          <div className="flex aspect-[16/7] w-full flex-col items-center justify-center gap-2 rounded-panel border border-border bg-surface-subtle xl:aspect-[16/10]">
            <Icon className="size-12 text-foreground-subtle" aria-hidden="true" />
            <span className="text-label text-foreground-muted">{[values.brand, values.model].filter(Boolean).join(" ") || t("settings.vehicle.yours")}</span>
          </div>
          <Alert tone="info" title={locked ? t("settings.vehicle.lockedTitle") : t("settings.vehicle.openTitle")}>
            {locked ? t("settings.vehicle.lockedBody") : t("settings.vehicle.openBody")}
          </Alert>
        </div>
      </div>
    </SettingsForm>
  );
}

// ── Notifications ─────────────────────────────────────────────

function DriverNotificationsSection({ model }: { model: DriverSettingsModel }) {
  const t = useTranslations("driver");
  const client = useQueryClient();
  const [missionEmail, setMissionEmail] = useState(model.missionEmail);
  const save = useMutation({
    mutationFn: saveMissionEmail,
    onMutate: (on) => setMissionEmail(on),
    onSuccess: async (_data, on) => {
      toast.success(on ? t("settings.notifications.emailOn") : t("settings.notifications.emailOff"));
      await client.invalidateQueries({ queryKey: settingsKey() });
    },
    onError: (error) => {
      // Nothing is shown as saved that the server did not keep.
      setMissionEmail(model.missionEmail);
      toast.error(describeSettingsFailure(error).message);
    },
  });

  return (
    <SettingsPanel primary title={t("settings.notifications.title")} description={t("settings.notifications.description")}>
      <div className="divide-y divide-border">
        <ToggleRow icon={Package} title={t("settings.notifications.newMissions")} description={t("settings.notifications.newMissionsBody")} checked lockedNote={t("settings.notifications.essential")} />
        <ToggleRow icon={RefreshCw} title={t("settings.notifications.changes")} description={t("settings.notifications.changesBody")} checked lockedNote={t("settings.notifications.alwaysOn")} />
        <ToggleRow
          icon={Mail}
          title={t("settings.notifications.email")}
          description={model.profile.email ? t("settings.notifications.emailBody", { email: model.profile.email }) : t("settings.notifications.noEmail")}
          checked={missionEmail}
          disabled={save.isPending || !model.profile.email}
          onCheckedChange={(on) => save.mutate(on)}
        />
        <ToggleRow icon={MessageSquare} title={t("settings.notifications.messages")} description={t("settings.notifications.messagesBody")} checked lockedNote={t("settings.notifications.alwaysOn")} />
      </div>
      <p className="flex items-center gap-1.5 text-meta text-foreground-muted">
        <Lock className="size-3" aria-hidden="true" />
        {t("settings.notifications.noSms")}
      </p>
    </SettingsPanel>
  );
}

// ── Sécurité ──────────────────────────────────────────────────

function DriverSecuritySection({ model }: { model: DriverSettingsModel }) {
  const t = useTranslations("driver");
  const refresh = useRefresh();
  const sessions = useQuery({
    queryKey: settingsKey(),
    queryFn: fetchDriverSettings,
    staleTime: 30_000,
    select: (data): AccountSession[] =>
      data.sessions.map((session) => ({
        id: session.id,
        device: session.device ?? t("settings.security.unknownDevice"),
        location: [session.place, session.activity ? t("settings.security.active", { activity: session.activity }) : null].filter(Boolean).join(" · ") || null,
        lastActive: null,
        current: session.current,
      })),
  });
  return (
    <SecuritySection
      password={{
        changedAt: model.passwordChangedAt,
        fieldMap: DRIVER_PASSWORD_FIELDS,
        submit: async (values) => {
          await changeDriverPassword(values);
          await refresh();
        },
      }}
      sessions={{ query: sessions, revoke: revokeDriverSession, revokeOthers: revokeOtherDriverSessions }}
    />
  );
}

// ── Supprimer le compte ───────────────────────────────────────

function CloseDriverAccount() {
  const t = useTranslations("driver");
  return (
    <ClosingPanel
      checkPath={DRIVER_DELETION_CHECK}
      submit={deleteDriverAccount}
      consequences={[t("settings.delete.noMissions"), t("settings.delete.inactive"), t("settings.delete.kept")]}
    />
  );
}

