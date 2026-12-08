"use client";

import { useLocale, useTranslations } from "next-intl";
import { FormField, Input, Radio, RadioGroup, Select } from "@/design-system";
import { courierFields, VEHICLE_OPTIONS, type CourierField, type CourierForm, type VehicleChoice } from "../couriers/courier-form";

// The fields of a courier's record, shared by the form that adds him and the
// one that edits him. Which ones the server takes differs between the two:
// a birth date and a gender only at registration, a person to warn only on
// an edit (RegisterCourierRequest, UpdateCourierRequest).

export interface CourierFieldsProps {
  form: CourierForm;
  set: <Field extends CourierField>(field: Field, value: CourierForm[Field]) => void;
  errors: Partial<Record<CourierField, string>>;
  mode: "register" | "edit";
}

const GENDER_OPTIONS = [
  { value: "", key: "unspecified" },
  { value: "femme", key: "female" },
  { value: "homme", key: "male" },
] as const;

export function CourierIdentityFields({ form, set, errors, mode }: CourierFieldsProps) {
  const t = useTranslations("agency.courierForm");
  const fields = courierFields(useLocale());
  const field = (name: CourierField) => ({ id: fields[name].id, label: fields[name].label, error: errors[name] ?? null });
  const genderOptions = GENDER_OPTIONS.map((option) => ({ value: option.value, label: t(`gender.${option.key}`) }));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <FormField {...field("firstName")} required>
          <Input value={form.firstName} onChange={(event) => set("firstName", event.target.value)} maxLength={100} autoComplete="off" />
        </FormField>
        <FormField {...field("lastName")} required={mode === "register"}>
          <Input value={form.lastName} onChange={(event) => set("lastName", event.target.value)} maxLength={100} autoComplete="off" />
        </FormField>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <FormField {...field("phone")} required hint={t("hints.phone")}>
          <Input type="tel" inputMode="tel" value={form.phone} onChange={(event) => set("phone", event.target.value)} maxLength={20} autoComplete="off" />
        </FormField>
        <FormField {...field("email")} hint={t("hints.optional")}>
          <Input type="email" inputMode="email" value={form.email} onChange={(event) => set("email", event.target.value)} maxLength={255} autoComplete="off" />
        </FormField>
      </div>
      {mode === "register" && (
        <div className="grid gap-4 md:grid-cols-2">
          <FormField {...field("dateOfBirth")} hint={t("hints.dateOfBirth")}>
            <Input type="date" value={form.dateOfBirth} onChange={(event) => set("dateOfBirth", event.target.value)} />
          </FormField>
          <FormField {...field("gender")}>
            <Select value={form.gender} onChange={(event) => set("gender", event.target.value as CourierForm["gender"])} options={genderOptions} />
          </FormField>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <FormField {...field("quartier")} hint={t("hints.quartier")}>
          <Input value={form.quartier} onChange={(event) => set("quartier", event.target.value)} maxLength={255} autoComplete="off" />
        </FormField>
        <FormField {...field("address")} hint={t("hints.optional")}>
          <Input value={form.address} onChange={(event) => set("address", event.target.value)} maxLength={500} autoComplete="off" />
        </FormField>
      </div>
      {mode === "edit" && (
        <div className="grid gap-4 md:grid-cols-2">
          <FormField {...field("emergencyContactName")} hint={t("hints.emergencyContactName")}>
            <Input value={form.emergencyContactName} onChange={(event) => set("emergencyContactName", event.target.value)} maxLength={255} autoComplete="off" />
          </FormField>
          <FormField {...field("emergencyContactPhone")}>
            <Input type="tel" inputMode="tel" value={form.emergencyContactPhone} onChange={(event) => set("emergencyContactPhone", event.target.value)} maxLength={20} autoComplete="off" />
          </FormField>
        </div>
      )}
    </div>
  );
}

export function CourierVehicleFields({ form, set, errors, mode }: CourierFieldsProps) {
  const t = useTranslations("agency.courierForm");
  const fields = courierFields(useLocale());
  const field = (name: CourierField) => ({ id: fields[name].id, label: fields[name].label, error: errors[name] ?? null });
  return (
    <div className="flex flex-col gap-4">
      <div id={fields.vehicleType.id}>
        <RadioGroup
          label={fields.vehicleType.label}
          value={form.vehicleType || undefined}
          onValueChange={(value) => set("vehicleType", value as VehicleChoice)}
          required={mode === "register"}
          error={errors.vehicleType ?? null}
          className="md:grid md:grid-cols-2 md:gap-x-6"
        >
          {VEHICLE_OPTIONS.map((option) => (
            <Radio key={option.value} value={option.value} label={t(`vehicleOptions.${option.value}.label`)} description={t(`vehicleOptions.${option.value}.description`)} />
          ))}
        </RadioGroup>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <FormField {...field("vehicleMake")} hint={t("hints.vehicleMake")}>
          <Input value={form.vehicleMake} onChange={(event) => set("vehicleMake", event.target.value)} maxLength={100} autoComplete="off" />
        </FormField>
        <FormField {...field("vehiclePlate")} hint={t("hints.vehiclePlate")}>
          <Input value={form.vehiclePlate} onChange={(event) => set("vehiclePlate", event.target.value)} maxLength={20} autoComplete="off" />
        </FormField>
        <FormField {...field("vehicleColor")} hint={t("hints.optional")}>
          <Input value={form.vehicleColor} onChange={(event) => set("vehicleColor", event.target.value)} maxLength={50} autoComplete="off" />
        </FormField>
        <FormField {...field("vehicleYear")} hint={t("hints.optional")}>
          <Input inputMode="numeric" value={form.vehicleYear} onChange={(event) => set("vehicleYear", event.target.value)} maxLength={4} autoComplete="off" />
        </FormField>
      </div>
    </div>
  );
}
