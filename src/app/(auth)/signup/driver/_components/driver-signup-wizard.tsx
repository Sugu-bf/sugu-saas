"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Circle,
  FileText,
  FileUp,
  Hourglass,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from "@/components/icons";
import {
  Alert,
  Button,
  FormField,
  Input,
  PasswordInput,
  Radio,
  RadioGroup,
  Select,
  Stepper,
  cn,
} from "@/design-system";
import { useLogout } from "@/features/auth";
import { AuthCard } from "@/features/auth/components/auth-frame";
import { OTP_LENGTH, OtpInput } from "@/features/auth/components/otp-input";
import { passwordCriteria, passwordPolicyError } from "@/features/auth/password-policy";
import { COURIER_FILE_PATH, COURIER_STATUS_PENDING_KYC, courierCanWork, homePathFor } from "@/lib/auth/session-user";
import { queryKeys } from "@/lib/query";
import { useHydrated } from "@/lib/utils/use-hydrated";

type Step = "CODE" | "PERSONAL" | "VERIFY_EMAIL" | "VEHICLE" | "DOCUMENTS" | "PENDING";

const STEP_IDS = ["code", "identity", "email", "vehicle", "documents"] as const;

const STEP_INDEX: Record<Exclude<Step, "PENDING">, number> = {
  CODE: 0,
  PERSONAL: 1,
  VERIFY_EMAIL: 2,
  VEHICLE: 3,
  DOCUMENTS: 4,
};

const PHONE_PREFIXES = [
  { value: "+226", label: "BF +226" },
  { value: "+225", label: "CI +225" },
  { value: "+229", label: "BJ +229" },
  { value: "+228", label: "TG +228" },
  { value: "+223", label: "ML +223" },
  { value: "+227", label: "NE +227" },
  { value: "+221", label: "SN +221" },
];

const VEHICLE_TYPES = ["moto", "velo", "voiture"] as const;

const FILE_INPUT = cn(
  "w-full min-w-0 rounded-control border border-border-control bg-surface text-body text-foreground-muted",
  "file:mr-3 file:h-control file:cursor-pointer file:border-0 file:border-r file:border-border file:bg-surface-subtle file:px-3 file:text-label file:text-foreground",
  "touch:file:h-touch",
);

/**
 * Courier signup: agency code → identity → e-mail check → vehicle → KYC
 * documents → waiting for the agency.
 *
 * The page never activates anything: the account stays `PENDING_KYC` until
 * the agency approves it, and the API refuses courier operations until then.
 */
export function DriverSignupWizard() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const logout = useLogout();

  // `?step=pending`: a signed-in courier still awaiting approval (see RoleGuard).
  const [step, setStep] = useState<Step>(() => (searchParams?.get("step") === "pending" ? "PENDING" : "CODE"));

  // -- Step 1: Code --
  const [code, setCode] = useState(() => (searchParams?.get("ref") ?? "").toUpperCase());
  const hasCode = code.length >= 6;
  const [isVerifying, setIsVerifying] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [agencyName, setAgencyName] = useState("");
  const [partnerId, setPartnerId] = useState<number | string>("");

  const handleNextToPersonal = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasCode) {
      setCodeError(t("driver.errors.codeRequired"));
      return;
    }
    setIsVerifying(true);
    setCodeError("");
    try {
      const { validateCourierCode } = await import("@/features/auth/service");
      const res = await validateCourierCode(code);
      setAgencyName(res.agency_name);
      setPartnerId(res.partner_id);
      setStep("PERSONAL");
    } catch (error: Error | unknown) {
      setAgencyName("");
      setCodeError((error as Error).message || t("driver.errors.codeInvalid"));
    } finally {
      setIsVerifying(false);
    }
  };

  // -- Step 2: Personal Info --
  const [isRegistering, setIsRegistering] = useState(false);
  const [registerError, setRegisterError] = useState("");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phonePrefix, setPhonePrefix] = useState("+226");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [gender, setGender] = useState("");

  // The courier sign-up rule (CourierSignupController): 8 characters, both cases, a digit.
  const criteria = passwordCriteria(password, { mixedCase: true }, locale);
  const hydrated = useHydrated();

  const [courierId, setCourierId] = useState("");

  const handleRegisterUser = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setRegisterError(t("driver.errors.passwordMismatch"));
      return;
    }
    if (!firstName || !lastName || !phone || !email || !password) {
      setRegisterError(t("driver.errors.requiredFields"));
      return;
    }
    const weak = passwordPolicyError(password, { mixedCase: true }, locale);
    if (weak) {
      setRegisterError(weak);
      return;
    }
    setRegisterError("");
    setIsRegistering(true);

    try {
      const { registerCourier } = await import("@/features/auth/service");
      const payload: Record<string, unknown> = {
        code,
        first_name: firstName,
        last_name: lastName,
        phone: phonePrefix + phone,
        email,
        password,
      };
      if (gender) payload.gender = gender;

      await registerCourier(payload);
      setPassword("");
      setConfirmPassword("");
      setStep("VERIFY_EMAIL");
    } catch (error: unknown) {
      const err = error as Error & { status?: number; errors?: Record<string, string[]> };
      if (err.errors && err.errors.email) {
        setRegisterError(err.errors.email[0]);
      } else if (err.errors && err.errors.phone) {
        setRegisterError(err.errors.phone[0]);
      } else {
        setRegisterError(err.status === 429 ? t("driver.errors.throttled") : t("driver.errors.registerFailed"));
      }
    } finally {
      setIsRegistering(false);
    }
  };

  // -- Step 2.5: Verify Email --
  const [otpCode, setOtpCode] = useState("");
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState("");

  const handleVerifyEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (otpCode.length < OTP_LENGTH) {
      setOtpError(t("driver.errors.otpRequired"));
      return;
    }
    setOtpError("");
    setIsVerifyingOtp(true);
    try {
      const { verifyCourier, getMe } = await import("@/features/auth/service");
      const proof = await verifyCourier({ identifier: email.trim(), code: otpCode });
      setOtpCode("");
      // The browser may have rejected the cookie. Confirm the same session before showing the file.
      const user = await getMe().catch(() => null);
      if (
        !user || user.id !== proof.user.id || user.role !== "courier" || !user.email_verified_at ||
        user.courier_status !== COURIER_STATUS_PENDING_KYC || user.delivery_partner_id !== String(partnerId)
      ) {
        setOtpError(t("driver.errors.session"));
        return;
      }
      queryClient.setQueryData(queryKeys.auth.me(), user);
      setCourierId(proof.courierId);
      setStep("VEHICLE");
    } catch (error: unknown) {
      const status = (error as { status?: number }).status;
      setOtpError(status === 422 ? t("driver.errors.otpInvalid") : status === 429 ? t("driver.errors.throttled") : t("driver.errors.session"));
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // -- Step 3: Vehicle Info --
  const [vehicleType, setVehicleType] = useState("moto");
  const [vehicleMake, setVehicleMake] = useState("");
  const [vehiclePlate, setVehiclePlate] = useState("");
  const [quartier, setQuartier] = useState("");

  const handleSaveVehicle = async (e: FormEvent) => {
    e.preventDefault();
    if (!vehicleMake || !vehiclePlate || !quartier) {
      setRegisterError(t("driver.errors.vehicleRequired"));
      return;
    }
    setRegisterError("");
    setIsRegistering(true);
    try {
      const { updateVehicleCourier } = await import("@/features/auth/service");
      const payload: Record<string, unknown> = {
        vehicle_type: vehicleType,
        vehicle_make: vehicleMake,
        vehicle_plate: vehiclePlate,
        quartier,
      };

      await updateVehicleCourier(payload);
      setStep("DOCUMENTS");
    } catch (error: unknown) {
      setRegisterError((error as Error).message || t("driver.errors.vehicleFailed"));
    } finally {
      setIsRegistering(false);
    }
  };

  // -- Step 4: Documents --
  const [cniFile, setCniFile] = useState<File | null>(null);
  const [permisFile, setPermisFile] = useState<File | null>(null);
  const [carteGriseFile, setCarteGriseFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const handleUploadDocuments = async () => {
    if (!courierId) {
      setUploadError(t("driver.errors.session"));
      return;
    }
    setIsUploading(true);
    try {
      const { apiFetch } = await import("@/lib/http/client");

      const upload = async (file: File, type: string) => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout
        const fd = new FormData();
        fd.append("files[]", file);
        fd.append("document_type", type);
        fd.append("document_name", type);
        const res = await apiFetch(`agencies/${partnerId}/couriers/${courierId}/kyc-documents`, {
          method: "POST",
          body: fd,
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (!res.ok) throw new Error(`Upload ${type} failed: ${res.status}`);
      };

      if (cniFile) await upload(cniFile, "id_card");
      if (permisFile) await upload(permisFile, "driver_license");
      if (carteGriseFile) await upload(carteGriseFile, "vehicle_registration");
      setUploadError("");
      setStep("PENDING");
    } catch {
      setUploadError(t("driver.errors.uploadFailed"));
    } finally {
      setIsUploading(false);
    }
  };

  // -- Pending: ask the API where the account stands --
  const [isChecking, setIsChecking] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ tone: "info" | "danger"; text: string } | null>(null);

  const handleCheckStatus = async () => {
    setIsChecking(true);
    setStatusNotice(null);
    try {
      const { getMe } = await import("@/features/auth/service");
      const user = await getMe();
      if (!user) {
        router.push("/login");
        return;
      }
      if (user.role === "courier" && !courierCanWork(user)) {
        setStatusNotice({ tone: "info", text: t("driver.errors.stillReviewing") });
        return;
      }
      queryClient.setQueryData(queryKeys.auth.me(), user);
      router.push(homePathFor(user));
    } catch {
      setStatusNotice({ tone: "danger", text: t("driver.errors.statusUnavailable") });
    } finally {
      setIsChecking(false);
    }
  };

  const stepper =
    step === "PENDING" ? undefined : (
      <Stepper
        steps={STEP_IDS.map((id) => ({ id, label: t(`driver.steps.${id}`) }))}
        currentStep={STEP_INDEX[step]}
        label={t("driver.stepperLabel")}
      />
    );

  if (step === "CODE") {
    return (
      <AuthCard
        wide
        header={stepper}
        title={t("driver.code.title")}
        description={t("driver.code.description")}
      >
        <form method="post" onSubmit={handleNextToPersonal} className="flex flex-col gap-4" noValidate>
          <FormField
            label={t("driver.code.label")}
            id="recruitment-code"
            error={codeError || null}
            hint={t("driver.code.hint")}
            required
          >
            <Input
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setCodeError("");
              }}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="font-medium tracking-wide uppercase"
            />
          </FormField>
          <Button type="submit" variant="primary" trailingIcon={ArrowRight} loading={isVerifying} disabled={!hydrated} className="h-touch w-full">
            {t("driver.code.submit")}
          </Button>
          <Button asChild variant="quiet" icon={ArrowLeft} className="w-full">
            <Link href="/login">{t("common.backToLogin")}</Link>
          </Button>
        </form>
      </AuthCard>
    );
  }

  if (step === "PERSONAL") {
    return (
      <AuthCard
        wide
        header={stepper}
        title={t("driver.personal.title")}
        description={t("driver.personal.description")}
      >
        <form method="post" onSubmit={handleRegisterUser} className="flex flex-col gap-4" noValidate>
          {agencyName && (
            <Alert tone="success" title={t("driver.personal.agency", { name: agencyName })}>
              {t("driver.personal.codeVerified")}
            </Alert>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <FormField label={t("common.lastName")} id="last-name" required>
              <Input value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" />
            </FormField>
            <FormField label={t("common.firstName")} id="first-name" required>
              <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" />
            </FormField>
          </div>

          <FormField label={t("common.phone")} id="phone" hint={t("driver.personal.phoneHint")} required>
            <PhoneRow prefix={phonePrefix} onPrefixChange={setPhonePrefix}>
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </PhoneRow>
          </FormField>

          <FormField label={t("driver.personal.gender")} id="gender">
            <Select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              placeholder={t("driver.personal.genderUnset")}
              options={[
                { value: "homme", label: t("driver.personal.male") },
                { value: "femme", label: t("driver.personal.female") },
              ]}
            />
          </FormField>

          <FormField label={t("common.emailLabel")} id="email" required>
            <Input
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </FormField>

          <FormField label={t("common.passwordLabel")} id="password" required>
            <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </FormField>
          <ul className="-mt-2 flex flex-col gap-1 text-meta text-foreground-muted" aria-label={t("driver.personal.criteriaLabel")}>
            {criteria.map((criterion) => (
              <Criterion key={criterion.key} met={criterion.met}>
                {criterion.label}
              </Criterion>
            ))}
          </ul>

          <FormField label={t("common.confirmPasswordLabel")} id="password-confirmation" required>
            <PasswordInput
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </FormField>

          {registerError && <Alert tone="danger" title={registerError} />}

          <Button type="submit" variant="primary" icon={UserPlus} loading={isRegistering} disabled={!hydrated} className="h-touch w-full">
            {t("common.createAccount")}
          </Button>
          <Button variant="quiet" icon={ArrowLeft} onClick={() => setStep("CODE")} disabled={isRegistering} className="w-full">
            {t("driver.personal.changeCode")}
          </Button>
        </form>
      </AuthCard>
    );
  }

  if (step === "VERIFY_EMAIL") {
    return (
      <AuthCard
        wide
        header={stepper}
        title={t("common.verifyEmailTitle")}
        description={t.rich("driver.codeSentTo", {
          target: email.trim(),
          strong: (chunks) => <strong className="break-all">{chunks}</strong>,
        })}
      >
        <form method="post" onSubmit={handleVerifyEmail} className="flex flex-col gap-4" noValidate>
          <FormField label={t("common.confirmationCode")} id="email-otp" error={otpError || null} required>
            <OtpInput value={otpCode} onChange={setOtpCode} autoFocus />
          </FormField>
          <Button type="submit" variant="primary" icon={MailCheck} loading={isVerifyingOtp} className="h-touch w-full">
            {t("common.verifyEmail")}
          </Button>
          <Button type="button" variant="quiet" disabled={isVerifyingOtp} onClick={() => {
            setOtpError("");
            setOtpCode("");
            setStep("PERSONAL");
          }}>
            {t("driver.editIdentity")}
          </Button>
          <Link href="/login" className="text-center text-label text-foreground">{t("common.signIn")}</Link>
        </form>
      </AuthCard>
    );
  }

  if (step === "VEHICLE") {
    return (
      <AuthCard
        wide
        header={stepper}
        title={t("driver.vehicle.title")}
        description={t("driver.vehicle.description")}
      >
        <form onSubmit={handleSaveVehicle} className="flex flex-col gap-4" noValidate>
          <FormField label={t("driver.vehicle.area")} id="quartier" hint={t("driver.vehicle.areaHint")} required>
            <Input value={quartier} onChange={(e) => setQuartier(e.target.value)} />
          </FormField>

          <RadioGroup label={t("driver.vehicle.type")} value={vehicleType} onValueChange={setVehicleType} required>
            {VEHICLE_TYPES.map((type) => (
              <Radio key={type} value={type} label={t(`driver.vehicleTypes.${type}`)} />
            ))}
          </RadioGroup>

          <div className="grid gap-4 md:grid-cols-2">
            <FormField label={t("driver.vehicle.make")} id="vehicle-make" required>
              <Input value={vehicleMake} onChange={(e) => setVehicleMake(e.target.value)} />
            </FormField>
            <FormField label={t("driver.vehicle.plate")} id="vehicle-plate" required>
              <Input
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                autoCapitalize="characters"
                className="uppercase"
              />
            </FormField>
          </div>

          {registerError && <Alert tone="danger" title={registerError} />}

          <Button type="submit" variant="primary" trailingIcon={ArrowRight} loading={isRegistering} className="h-touch w-full">
            {t("driver.vehicle.continue")}
          </Button>
        </form>
      </AuthCard>
    );
  }

  if (step === "DOCUMENTS") {
    return (
      <AuthCard
        wide
        header={stepper}
        title={t("driver.documents.title")}
        description={t("driver.documents.description")}
      >
        <div className="flex flex-col gap-4">
          <FormField label={t("driver.documents.idCard")} id="doc-id" required>
            <input
              id="doc-id"
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => setCniFile(e.target.files?.[0] || null)}
              className={FILE_INPUT}
            />
          </FormField>
          <FormField label={t("driver.documents.license")} id="doc-license" required>
            <input
              id="doc-license"
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => setPermisFile(e.target.files?.[0] || null)}
              className={FILE_INPUT}
            />
          </FormField>
          <FormField label={t("driver.documents.registration")} id="doc-registration">
            <input
              id="doc-registration"
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => setCarteGriseFile(e.target.files?.[0] || null)}
              className={FILE_INPUT}
            />
          </FormField>

          {uploadError && <Alert tone="warning" title={uploadError} />}
          <Button
            variant="primary"
            icon={FileUp}
            onClick={handleUploadDocuments}
            loading={isUploading}
            disabled={!cniFile || !permisFile}
            className="h-touch w-full"
          >
            {t("driver.documents.submit")}
          </Button>
          {(!cniFile || !permisFile) && (
            <p className="-mt-2 text-center text-meta text-foreground-muted">
              {t("driver.documents.required")}
            </p>
          )}
          <Button variant="quiet" onClick={() => setStep("PENDING")} disabled={isUploading} className="w-full">
            {t("driver.documents.skip")}
          </Button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      wide
      title={t("driver.pending.title")}
      description={t("driver.pending.description")}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-panel border border-warning-border bg-warning-bg p-3 text-warning-fg">
          <Hourglass className="mt-0.5 size-4 shrink-0 text-warning-icon" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-body font-semibold">{t("driver.pending.waiting")}</p>
            <p className="mt-0.5 text-body">
              {agencyName
                ? t("driver.pending.reviewingNamed", { agency: agencyName })
                : t("driver.pending.reviewing")}
            </p>
          </div>
        </div>

        {statusNotice && <Alert tone={statusNotice.tone} title={statusNotice.text} />}

        <Button variant="primary" icon={RefreshCw} onClick={handleCheckStatus} loading={isChecking} className="h-touch w-full">
          {t("driver.pending.checkStatus")}
        </Button>
        {/* A file sent in part used to end here, with nothing left to do but wait. */}
        <Button asChild icon={FileText} className="w-full">
          <Link href={COURIER_FILE_PATH}>{t("driver.pending.openFile")}</Link>
        </Button>
        <Button icon={LogOut} onClick={() => logout.mutate()} loading={logout.isPending} className="w-full">
          {t("driver.pending.logout")}
        </Button>
        <p className="flex items-start gap-2 text-meta text-foreground-muted">
          <ShieldCheck className="mt-px size-3.5 shrink-0 text-foreground-subtle" aria-hidden="true" />
          {t("driver.pending.question")}
        </p>
      </div>
    </AuthCard>
  );
}

function Criterion({ met, children }: { met: boolean; children: ReactNode }) {
  const t = useTranslations("auth.driver.personal");
  const Icon = met ? Check : Circle;
  return (
    <li className={cn("flex items-center gap-1.5", met && "text-success-fg")}>
      <Icon className={cn("size-3.5 shrink-0", met ? "text-success-icon" : "text-foreground-subtle")} aria-hidden="true" />
      <span>{children}</span>
      <span className="sr-only">{met ? t("criterionMet") : t("criterionUnmet")}</span>
    </li>
  );
}

function PhoneRow({
  prefix,
  onPrefixChange,
  children,
}: {
  prefix: string;
  onPrefixChange: (prefix: string) => void;
  children: ReactNode;
}) {
  const t = useTranslations("auth.driver.personal");
  return (
    <div className="flex gap-2">
      <div className="w-28 shrink-0">
        <Select
          aria-label={t("phonePrefix")}
          // Outside the field wiring: the label and the id belong to the number.
          id="phone-prefix"
          required={false}
          value={prefix}
          onChange={(e) => onPrefixChange(e.target.value)}
          options={PHONE_PREFIXES}
        />
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
