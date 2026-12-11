"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeft, Lock, LogIn, Mail, ShieldCheck } from "@/components/icons";
import { Alert, Button, FormField, Input, PasswordInput } from "@/design-system";
import { useLogin, useVerifyOtp } from "@/features/auth";
import { loginSchema, type AuthValidationKey, type LoginPayload } from "@/features/auth/schema";
import { useHydrated } from "@/lib/utils/use-hydrated";
import { OTP_LENGTH, OtpInput } from "./components/otp-input";

const LINK = "rounded-compact font-medium text-primary underline underline-offset-2 hover:text-primary-hover";

/**
 * Login form component.
 * Zero business logic — delegates to useLogin() / useVerifyOtp().
 */
export function LoginForm({ initialReason }: { initialReason?: string }) {
  const t = useTranslations("auth");
  const loginMutation = useLogin();
  const verifyOtpMutation = useVerifyOtp();
  const [errors, setErrors] = useState<Partial<Record<keyof LoginPayload, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(initialReason === "expired");
  const accountClosed = initialReason === "account_closed";
  // Before hydration the form would be sent by the browser itself (UAT-004).
  const hydrated = useHydrated();

  // 2FA state
  const [is2FA, setIs2FA] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [otpCode, setOtpCode] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrors({});
    setServerError(null);
    setSessionExpired(false);

    const formData = new FormData(e.currentTarget);
    const raw = {
      email: formData.get("email") as string,
      password: formData.get("password") as string,
    };

    // Client‑side Zod validation
    const result = loginSchema.safeParse(raw);
    if (!result.success) {
      const fieldErrors: typeof errors = {};
      result.error.issues.forEach((issue) => {
        const field = issue.path[0] as keyof LoginPayload;
        fieldErrors[field] ??= t(issue.message as AuthValidationKey);
      });
      setErrors(fieldErrors);
      return;
    }

    try {
      const resp = await loginMutation.mutateAsync(result.data);
      if ("verification_required" in resp && resp.verification_required) {
        setIs2FA(true);
        setIdentifier(resp.identifier);
        setOtpCode("");
        setServerError(null);
      }
    } catch (err: unknown) {
      const error = err as Error & { status?: number; errors?: Record<string, string[]> };
      const status = error.status ?? 0;

      if (status === 422 && error.errors) {
        setErrors(
          Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0]])) as typeof errors,
        );
      } else if (status === 401) {
        setServerError(t("login.invalidCredentials"));
      } else if (status === 429) {
        setServerError(t("login.tooManyAttempts"));
      } else {
        // Only an HTTP refusal carries a message written for the user; a
        // network failure or an unexpected payload gets a plain sentence.
        setServerError((status && error.message) || t("login.unexpected"));
      }
    }
  }

  async function handleVerifyOtp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServerError(null);

    if (otpCode.length !== OTP_LENGTH) {
      setServerError(t("validation.codeSixDigits"));
      return;
    }

    try {
      await verifyOtpMutation.mutateAsync({
        identifier,
        code: otpCode,
        type: 3, // LoginVerification
      });
    } catch (err: unknown) {
      const error = err as Error & { status?: number };
      setServerError(
        error.status ? error.message || t("login.codeIncorrect") : t("login.verifyUnavailable"),
      );
    }
  }

  if (is2FA) {
    return (
      <form method="post" onSubmit={handleVerifyOtp} className="flex flex-col gap-4" noValidate>
        <Alert tone="info" title={t("login.twoFactorTitle")}>
          {t.rich("common.codeSentTo", {
            target: identifier,
            strong: (chunks) => <strong className="break-all">{chunks}</strong>,
          })}
        </Alert>
        {accountClosed && !serverError && (
        <Alert tone="info" title={t("login.accountClosedTitle")}>
          {t("login.accountClosedText")}
        </Alert>
      )}
      {serverError && <Alert tone="danger" title={serverError} />}
        <FormField label={t("common.verificationCode")} id="otp" required>
          <OtpInput value={otpCode} onChange={setOtpCode} name="otp" autoFocus />
        </FormField>
        <Button
          type="submit"
          variant="primary"
          icon={ShieldCheck}
          loading={verifyOtpMutation.isPending}
          disabled={!hydrated}
          className="h-touch w-full"
        >
          {t("login.verifyAndSignIn")}
        </Button>
        <Button
          variant="quiet"
          icon={ArrowLeft}
          onClick={() => {
            setIs2FA(false);
            setServerError(null);
          }}
          className="w-full"
        >
          {t("common.backToLogin")}
        </Button>
      </form>
    );
  }

  return (
    // POST, and no button before hydration: the e-mail and the password never
    // travel in the address, its history or the server logs (UAT-004).
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate aria-busy={!hydrated || undefined}>
      {sessionExpired && !serverError && (
        <Alert tone="warning" title={t("login.sessionExpiredTitle")}>
          {t("login.sessionExpiredText")}
        </Alert>
      )}
      {serverError && <Alert tone="danger" title={serverError} />}

      <FormField label={t("common.emailLabel")} id="email" error={errors.email} required>
        <Input
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          leadingIcon={Mail}
          placeholder={t("common.emailPlaceholder")}
        />
      </FormField>

      <FormField label={t("common.passwordLabel")} id="password" error={errors.password} required>
        <PasswordInput name="password" autoComplete="current-password" leadingIcon={Lock} />
      </FormField>

      <p className="-mt-1 text-right text-label">
        <Link href="/forgot-password" className={LINK}>
          {t("login.forgotPassword")}
        </Link>
      </p>

      <Button type="submit" variant="primary" icon={LogIn} loading={loginMutation.isPending} disabled={!hydrated} className="h-touch w-full">
        {t("common.signIn")}
      </Button>

      <p className="border-t border-border pt-4 text-center text-body text-foreground-muted">
        {t.rich("login.courierPrompt", {
          link: (chunks) => (
            <Link href="/signup/driver" className={LINK}>
              {chunks}
            </Link>
          ),
        })}
      </p>
    </form>
  );
}
