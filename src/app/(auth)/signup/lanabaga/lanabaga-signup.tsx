"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, MailCheck } from "@/components/icons";
import { Alert, Button, FormField, Input, PasswordInput, Stepper } from "@/design-system";
import { AuthCard } from "@/features/auth/components/auth-frame";
import { OTP_LENGTH, OtpInput } from "@/features/auth/components/otp-input";
import { passwordHint, passwordPolicyError } from "@/features/auth/password-policy";
import { registerLanabaga, verifyLanabaga } from "@/features/auth/service";
import { PhoneInput } from "@/features/lanaya/components/network";
import { LANABAGA_FILE_PATH } from "@/lib/auth/session-user";
import { queryKeys } from "@/lib/query";
import { useHydrated } from "@/lib/utils/use-hydrated";

// ============================================================
// Devenir Lanabaga — a new SUGU account and its draft application.
//
// An ordinary account (no new user type). The server answers every sign-up
// the same way, without saying who is registered, and opens no session: the
// code sent to the address does. An existing account applies from its own
// space.
// ============================================================

/** Pilot country (DEC-05). The server refuses any country whose onboarding is closed. */
const PILOT_COUNTRY = { code: "BF" };

const STEP_IDS = ["account", "email", "application"] as const;

type Fields = "first_name" | "last_name" | "phone" | "email" | "password" | "confirm" | "city";

export function LanabagaSignup() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<"account" | "email">("account");
  const [values, setValues] = useState<Record<Fields, string>>({ first_name: "", last_name: "", phone: "", email: "", password: "", confirm: "", city: "" });
  const [errors, setErrors] = useState<Partial<Record<Fields, string>>>({});
  // The form holds a password: no native submission before hydration (UAT-004).
  const hydrated = useHydrated();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);

  const set = (field: Fields) => (value: string) => setValues((current) => ({ ...current, [field]: value }));

  async function finish() {
    await queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    router.replace(LANABAGA_FILE_PATH);
  }

  async function register(event: FormEvent) {
    event.preventDefault();
    const found: Partial<Record<Fields, string>> = {};
    if (values.first_name.trim().length < 2) found.first_name = t("lanabaga.errors.firstName");
    if (values.last_name.trim().length < 2) found.last_name = t("lanabaga.errors.lastName");
    if (values.phone.trim().length < 6) found.phone = t("lanabaga.errors.phone");
    if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) found.email = t("lanabaga.errors.email");
    const weak = passwordPolicyError(values.password, { mixedCase: true }, locale);
    if (weak) found.password = weak;
    if (values.confirm !== values.password) found.confirm = t("lanabaga.errors.confirm");
    if (values.city.trim().length < 2) found.city = t("lanabaga.errors.city");
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      await registerLanabaga({
        first_name: values.first_name.trim(),
        last_name: values.last_name.trim(),
        phone: values.phone.trim(),
        email: values.email.trim(),
        password: values.password,
        country_code: PILOT_COUNTRY.code,
        city: values.city.trim(),
      });
      // The same next step for everyone: the code, if the sign-up could go ahead.
      setStep("email");
    } catch (error) {
      const failure = error as Error & { errors?: Record<string, string[]> };
      const fieldErrors: Partial<Record<Fields, string>> = {};
      for (const field of ["first_name", "last_name", "phone", "email", "password", "city"] as Fields[]) {
        const message = failure.errors?.[field]?.[0];
        if (message) fieldErrors[field] = message;
      }
      setErrors(fieldErrors);
      // The server words its refusals for the user, the code prefix aside.
      setProblem(Object.keys(fieldErrors).length > 0 ? null : (failure.message ?? "").replace(/^SUGU-[A-Z0-9-]+:\s*/, "") || t("lanabaga.errors.failed"));
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (code.length < OTP_LENGTH) {
      setCodeError(t("lanabaga.errors.codeLength", { length: OTP_LENGTH }));
      return;
    }
    setCodeError(null);
    setBusy(true);
    try {
      await verifyLanabaga({ identifier: values.email.trim(), code });
      await finish();
    } catch (error) {
      setCodeError((error as Error).message || t("lanabaga.errors.codeInvalid"));
    } finally {
      setBusy(false);
    }
  }

  const stepper = (
    <Stepper
      steps={STEP_IDS.map((id) => ({ id, label: t(`lanabaga.steps.${id}`) }))}
      currentStep={step === "account" ? 0 : 1}
      label={t("lanabaga.stepperLabel")}
    />
  );

  if (step === "email") {
    return (
      <AuthCard
        wide
        header={stepper}
        title={t("common.verifyEmailTitle")}
        description={t.rich("lanabaga.codeSentTo", {
          length: OTP_LENGTH,
          email: values.email.trim(),
          strong: (chunks) => <strong className="break-all">{chunks}</strong>,
        })}
      >
        <form method="post" onSubmit={verify} className="flex flex-col gap-4" noValidate>
          <FormField label={t("common.confirmationCode")} id="email-otp" error={codeError} required>
            <OtpInput value={code} onChange={setCode} autoFocus />
          </FormField>
          <Button type="submit" variant="primary" icon={MailCheck} loading={busy} className="h-touch w-full">
            {t("common.verifyEmail")}
          </Button>
          <Button variant="quiet" onClick={() => router.replace("/login")} disabled={busy}>
            {t("lanabaga.later")}
          </Button>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      wide
      header={stepper}
      title={t("lanabaga.title")}
      description={t("lanabaga.description")}
    >
      <form method="post" onSubmit={register} className="flex flex-col gap-4" noValidate>
        {problem && (
          <Alert tone="danger" title={t("lanabaga.problemTitle")}>
            {problem}
          </Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("common.firstName")} id="first-name" error={errors.first_name} required>
            <Input value={values.first_name} onChange={(e) => set("first_name")(e.target.value)} autoComplete="given-name" maxLength={100} />
          </FormField>
          <FormField label={t("common.lastName")} id="last-name" error={errors.last_name} required>
            <Input value={values.last_name} onChange={(e) => set("last_name")(e.target.value)} autoComplete="family-name" maxLength={100} />
          </FormField>
        </div>
        <FormField label={t("common.phone")} id="phone" error={errors.phone} hint={t("lanabaga.phoneHint")} required>
          <PhoneInput value={values.phone} onChange={(e) => set("phone")(e.target.value)} autoComplete="tel-national" maxLength={30} />
        </FormField>
        <FormField label={t("lanabaga.emailLabel")} id="email" error={errors.email} required>
          <Input type="email" value={values.email} onChange={(e) => set("email")(e.target.value)} autoComplete="email" maxLength={255} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("lanabaga.country")} id="country" hint={t("lanabaga.countryHint")}>
            <Input value={t("lanabaga.pilotCountry")} readOnly disabled />
          </FormField>
          <FormField label={t("lanabaga.city")} id="city" error={errors.city} required>
            <Input value={values.city} onChange={(e) => set("city")(e.target.value)} autoComplete="address-level2" placeholder={t("lanabaga.cityPlaceholder")} maxLength={100} />
          </FormField>
        </div>
        <FormField label={t("common.passwordLabel")} id="password" error={errors.password} hint={passwordHint({ mixedCase: true }, locale)} required>
          <PasswordInput value={values.password} onChange={(e) => set("password")(e.target.value)} autoComplete="new-password" />
        </FormField>
        <FormField label={t("common.confirmPasswordLabel")} id="password-confirm" error={errors.confirm} required>
          <PasswordInput value={values.confirm} onChange={(e) => set("confirm")(e.target.value)} autoComplete="new-password" />
        </FormField>
        <Button type="submit" variant="primary" trailingIcon={ArrowRight} loading={busy} disabled={!hydrated} className="h-touch w-full">
          {t("common.createAccount")}
        </Button>
        <p className="text-center text-label font-normal text-foreground-muted">
          {t.rich("lanabaga.haveAccount", {
            link: (chunks) => (
              <Link href={`/login?redirect=${encodeURIComponent(LANABAGA_FILE_PATH)}`} className="rounded-compact font-medium text-foreground underline underline-offset-2 hover:text-primary">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </form>
    </AuthCard>
  );
}
