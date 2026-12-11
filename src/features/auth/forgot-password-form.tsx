"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, KeyRound, Lock, LogIn, Mail, Send } from "@/components/icons";
import { Alert, Button, FormField, Input, PasswordInput } from "@/design-system";
import { useHydrated } from "@/lib/utils/use-hydrated";
import { OTP_LENGTH, OtpInput } from "./components/otp-input";
import { passwordHint, passwordPolicyError } from "./password-policy";

export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const hydrated = useHydrated();

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");

  // Step 1: ask for the code (e-mail)
  async function handleSendCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServerError(null);
    setEmailError(null);

    const targetEmail = email.trim();

    if (!targetEmail) {
      setEmailError(t("validation.emailRequired"));
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setEmailError(t("validation.emailNotValid"));
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });

      const json = await res.json();

      if (!res.ok) {
        setServerError(json.message ?? t("forgot.sendError"));
        return;
      }

      setStep(2);
    } catch {
      setServerError(t("common.networkError"));
    } finally {
      setLoading(false);
    }
  }

  // Step 2: code + new password
  async function handleResetPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServerError(null);
    setPasswordErrors({});

    const newErrors: Record<string, string> = {};
    if (!code || code.length !== OTP_LENGTH) newErrors.code = t("validation.codeSixDigits");
    if (!password) newErrors.password = t("validation.passwordRequired");
    else {
      const weak = passwordPolicyError(password, {}, locale);
      if (weak) newErrors.password = weak;
    }
    if (!passwordConfirmation) newErrors.password_confirmation = t("validation.confirmRequired");
    else if (password !== passwordConfirmation)
      newErrors.password_confirmation = t("validation.passwordMismatch");

    if (Object.keys(newErrors).length > 0) {
      setPasswordErrors(newErrors);
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          code,
          password,
          password_confirmation: passwordConfirmation,
        }),
      });

      const json = await res.json();

      if (!res.ok) {
        if (json.errors) {
          const mapped: Record<string, string> = {};
          for (const [k, v] of Object.entries(json.errors)) {
            mapped[k] = Array.isArray(v) ? v[0] : (v as string);
          }
          setPasswordErrors(mapped);
        } else {
          setServerError(json.message ?? t("forgot.resetError"));
        }
        return;
      }

      setStep(3);
    } catch {
      setServerError(t("common.networkError"));
    } finally {
      setLoading(false);
    }
  }

  if (step === 3) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success" title={t("forgot.successTitle")}>
          {t("forgot.successText")}
        </Alert>
        <Button asChild variant="primary" icon={LogIn} className="h-touch w-full">
          <Link href="/login">{t("common.signIn")}</Link>
        </Button>
      </div>
    );
  }

  if (step === 2) {
    return (
      <form method="post" onSubmit={handleResetPassword} className="flex flex-col gap-4" noValidate>
        <Alert tone="info" title={t("forgot.codeSentTitle")}>
          {t.rich("forgot.codeSentText", {
            email,
            strong: (chunks) => <strong className="break-all">{chunks}</strong>,
          })}
        </Alert>
        {serverError && <Alert tone="danger" title={serverError} />}

        <FormField label={t("common.verificationCode")} id="code" error={passwordErrors.code} required>
          <OtpInput value={code} onChange={setCode} autoFocus />
        </FormField>

        <FormField
          label={t("common.newPasswordLabel")}
          id="password"
          hint={passwordHint({}, locale)}
          error={passwordErrors.password}
          required
        >
          <PasswordInput
            name="password"
            autoComplete="new-password"
            leadingIcon={Lock}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </FormField>

        <FormField
          label={t("common.confirmPasswordLabel")}
          id="password_confirmation"
          error={passwordErrors.password_confirmation}
          required
        >
          <PasswordInput
            name="password_confirmation"
            autoComplete="new-password"
            leadingIcon={Lock}
            value={passwordConfirmation}
            onChange={(e) => setPasswordConfirmation(e.target.value)}
          />
        </FormField>

        <Button type="submit" variant="primary" icon={KeyRound} loading={loading} disabled={!hydrated} className="h-touch w-full">
          {t("forgot.resetSubmit")}
        </Button>
        <Button
          variant="quiet"
          icon={ArrowLeft}
          onClick={() => {
            setStep(1);
            setServerError(null);
          }}
          className="w-full"
        >
          {t("forgot.otherAddress")}
        </Button>
      </form>
    );
  }

  return (
    <form method="post" onSubmit={handleSendCode} className="flex flex-col gap-4" noValidate>
      {serverError && <Alert tone="danger" title={serverError} />}

      <FormField label={t("common.emailLabel")} id="email" error={emailError} required>
        <Input
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          leadingIcon={Mail}
          placeholder={t("common.emailPlaceholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </FormField>

      <Button type="submit" variant="primary" icon={Send} loading={loading} disabled={!hydrated} className="h-touch w-full">
        {t("forgot.sendCode")}
      </Button>
      <Button asChild variant="quiet" icon={ArrowLeft} className="w-full">
        <Link href="/login">{t("common.backToLogin")}</Link>
      </Button>
    </form>
  );
}
