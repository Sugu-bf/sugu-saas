"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, History, KeyRound, LogOut, Monitor, ShieldCheck, ShieldOff, Smartphone } from "@/components/icons";
import { Alert, Badge, Button, ConfirmDialog, Dialog, DialogContent, EmptyState, ErrorState, FormField, Input, PasswordInput, Skeleton, cn } from "@/design-system";
import { api, apiRequest } from "@/lib/http/client";
import { describeFailureWith } from "@/lib/http/failure";
import { intlLocale } from "@/i18n/locales";
import { LinkRow, SettingsPanel } from "./parts";
import { passwordHint, passwordPolicyError } from "@/features/auth/password-policy";
import { describeSettingsFailure } from "./use-draft";

// ============================================================
// Security of the signed-in account, the same three blocks for a
// seller, an agency and a courier: the password, the two-step
// sign-in, the open sessions — plus the sign-ins the server
// recorded. Each profile gives its own password and session calls;
// the two-step sign-in and the history are the account's.
// ============================================================

const DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" };

/** A date and time in the language of the screen (French by default), in the device's time zone. */
export function formatWhen(iso: string | null | undefined, locale: string = "fr"): string {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(intlLocale(locale), DATE_TIME_OPTIONS).format(date);
}

// ── Password ─────────────────────────────────────────────────

export interface PasswordValues {
  current: string;
  next: string;
  confirmation: string;
}

export interface PasswordCardProps {
  /** Null when the server does not know (changed before it was recorded). */
  changedAt: string | null | undefined;
  /** Sends the change; throws the server's refusal. */
  submit: (values: PasswordValues) => Promise<unknown>;
  /** Name of each field in the server's errors → the field of this form. */
  fieldMap: Record<string, keyof PasswordValues>;
}

const EMPTY_PASSWORD: PasswordValues = { current: "", next: "", confirmation: "" };

function checkPassword(values: PasswordValues, t: (key: "currentRequired" | "sameAsCurrent" | "mismatch") => string, locale: string): Partial<Record<keyof PasswordValues, string>> {
  const errors: Partial<Record<keyof PasswordValues, string>> = {};
  if (!values.current) errors.current = t("currentRequired");
  const weak = passwordPolicyError(values.next, {}, locale);
  if (weak) errors.next = weak;
  else if (values.next === values.current) errors.next = t("sameAsCurrent");
  if (values.confirmation !== values.next) errors.confirmation = t("mismatch");
  return errors;
}

export function PasswordCard({ changedAt, submit, fieldMap }: PasswordCardProps) {
  const t = useTranslations("settings.security.password");
  const locale = useLocale();
  const [values, setValues] = useState<PasswordValues>(EMPTY_PASSWORD);
  const [errors, setErrors] = useState<Partial<Record<keyof PasswordValues, string>>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const lock = useRef(false);

  const set = (key: keyof PasswordValues, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (lock.current) return;
    const local = checkPassword(values, (key) => t(`errors.${key}`), locale);
    setErrors(local);
    setNotice(null);
    if (Object.keys(local).length > 0) return;
    lock.current = true;
    setSaving(true);
    try {
      await submit(values);
      setValues(EMPTY_PASSWORD);
      toast.success(t("changedToast"));
      setNotice(t("changedNotice"));
    } catch (error) {
      const failure = describeSettingsFailure(error);
      const fields: Partial<Record<keyof PasswordValues, string>> = {};
      for (const [field, message] of Object.entries(failure.fields)) {
        const mapped = fieldMap[field];
        if (mapped) fields[mapped] = message;
      }
      setErrors(fields);
      if (Object.keys(fields).length === 0) toast.error(failure.message);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  return (
    <SettingsPanel title={t("title")} description={changedAt ? t("changedOn", { date: formatWhen(changedAt, locale) }) : t("changeHint")}>
      <form method="post" onSubmit={onSubmit} noValidate className="flex max-w-xl flex-col gap-4" aria-label={t("change")}>
        {notice && <Alert tone="success" title={notice} />}
        <FormField label={t("current")} required error={errors.current}>
          <PasswordInput value={values.current} onChange={(event) => set("current", event.target.value)} autoComplete="current-password" />
        </FormField>
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label={t("next")} required hint={passwordHint({}, locale)} error={errors.next}>
            <PasswordInput value={values.next} onChange={(event) => set("next", event.target.value)} autoComplete="new-password" />
          </FormField>
          <FormField label={t("confirmation")} required error={errors.confirmation}>
            <PasswordInput value={values.confirmation} onChange={(event) => set("confirmation", event.target.value)} autoComplete="new-password" />
          </FormField>
        </div>
        <div>
          <Button type="submit" variant="primary" icon={KeyRound} loading={saving}>
            {t("change")}
          </Button>
        </div>
      </form>
    </SettingsPanel>
  );
}

// ── Two-step sign-in ─────────────────────────────────────────

interface VerificationStatus {
  enabled: boolean;
  channel: "email";
  destination: string | null;
  can_enable: boolean;
  enabled_at: string | null;
}

const verificationKey = ["account", "login-verification"] as const;

async function fetchVerification(): Promise<VerificationStatus> {
  const response = await api.get<{ data: VerificationStatus }>("account/security/login-verification");
  return response.data;
}

export function useLoginVerification() {
  return useQuery({ queryKey: verificationKey, queryFn: fetchVerification, staleTime: 30_000 });
}

type Step = { kind: "password"; action: "enable" | "disable" } | { kind: "code"; destination: string };

export function LoginVerificationCard() {
  const t = useTranslations("settings.security.verification");
  const tc = useTranslations("settings.security");
  const locale = useLocale();
  const query = useLoginVerification();
  const client = useQueryClient();
  const [step, setStep] = useState<Step | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setStep(null);
    setPassword("");
    setCode("");
    setError(null);
  };

  const start = useMutation({
    mutationFn: (pwd: string) => api.post<{ data: { destination: string } }>("account/security/login-verification/start", { password: pwd }),
  });
  const confirm = useMutation({
    mutationFn: (value: string) => api.post<{ data: VerificationStatus }>("account/security/login-verification/confirm", { code: value }),
  });
  const disable = useMutation({
    mutationFn: (pwd: string) => apiRequest<{ data: VerificationStatus }>("account/security/login-verification", { method: "DELETE", body: { password: pwd } }),
  });

  const fail = (failure: unknown) => {
    const described = describeFailureWith(failure, { validation: t("checkInput") });
    setError(described.fields.password ?? described.fields.code ?? described.message);
  };

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!step || step.kind !== "password" || !password) {
      setError(tc("passwordRequired"));
      return;
    }
    setError(null);
    try {
      if (step.action === "enable") {
        const response = await start.mutateAsync(password);
        setPassword("");
        setStep({ kind: "code", destination: response.data.destination });
      } else {
        const response = await disable.mutateAsync(password);
        client.setQueryData(verificationKey, response.data);
        toast.success(t("disabledToast"));
        close();
      }
    } catch (failure) {
      fail(failure);
    }
  };

  const submitCode = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{4,8}$/.test(code)) {
      setError(t("codeRequired"));
      return;
    }
    setError(null);
    try {
      const response = await confirm.mutateAsync(code);
      client.setQueryData(verificationKey, response.data);
      toast.success(t("enabledToast"));
      close();
    } catch (failure) {
      fail(failure);
    }
  };

  const status = query.data;
  return (
    <SettingsPanel
      title={t("title")}
      description={t("description")}
      action={status ? <Badge tone={status.enabled ? "success" : "danger"}>{status.enabled ? tc("enabled") : tc("disabled")}</Badge> : undefined}
    >
      {query.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : query.isError || !status ? (
        <ErrorState title={t("unavailableTitle")} description={t("unavailableDescription")} onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-body text-foreground-muted">
            {status.enabled
              ? t("enabledOn", { date: formatWhen(status.enabled_at, locale), destination: status.destination ?? t("accountAddress") })
              : status.can_enable
                ? t("willSendTo", { destination: status.destination ?? "" })
                : t("addEmail")}
          </p>
          <div>
            {status.enabled ? (
              <Button variant="secondary" icon={ShieldOff} onClick={() => setStep({ kind: "password", action: "disable" })}>
                {t("disable")}
              </Button>
            ) : (
              <Button variant="primary" icon={ShieldCheck} disabled={!status.can_enable} onClick={() => setStep({ kind: "password", action: "enable" })}>
                {t("enable")}
              </Button>
            )}
          </div>
        </div>
      )}

      <Dialog open={step !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent
          title={step?.kind === "code" ? t("enterCode") : step?.action === "disable" ? t("disableTitle") : t("enableTitle")}
          description={
            step?.kind === "code"
              ? t("codeSent", { destination: step.destination })
              : t("confirmWithPassword")
          }
        >
          {step?.kind === "code" ? (
            <form onSubmit={submitCode} noValidate className="flex flex-col gap-4">
              <FormField label={t("codeLabel")} required error={error}>
                <Input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" autoComplete="one-time-code" className="tabular-nums tracking-widest" autoFocus />
              </FormField>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={close}>
                  {tc("cancel")}
                </Button>
                <Button type="submit" variant="primary" icon={ShieldCheck} loading={confirm.isPending}>
                  {t("confirm")}
                </Button>
              </div>
            </form>
          ) : (
            <form method="post" onSubmit={submitPassword} noValidate className="flex flex-col gap-4">
              <FormField label={tc("passwordLabel")} required error={error}>
                <PasswordInput value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" autoFocus />
              </FormField>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={close}>
                  {tc("cancel")}
                </Button>
                <Button
                  type="submit"
                  variant={step?.kind === "password" && step.action === "disable" ? "destructive" : "primary"}
                  loading={start.isPending || disable.isPending}
                >
                  {step?.kind === "password" && step.action === "disable" ? t("disable") : t("receiveCode")}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </SettingsPanel>
  );
}

// ── Sessions ─────────────────────────────────────────────────

export interface AccountSession {
  id: string;
  device: string;
  location: string | null;
  lastActive: string | null;
  current: boolean;
}

export interface SessionsCardProps {
  query: Pick<UseQueryResult<AccountSession[]>, "data" | "isPending" | "isError" | "refetch" | "isFetching">;
  revoke: (id: string) => Promise<unknown>;
  revokeOthers: () => Promise<unknown>;
}

function deviceIcon(device: string) {
  return /android|iphone|ipad|mobile/i.test(device) ? Smartphone : Monitor;
}

export function SessionsCard({ query, revoke, revokeOthers }: SessionsCardProps) {
  const t = useTranslations("settings.security.sessions");
  const locale = useLocale();
  const [target, setTarget] = useState<AccountSession | "others" | null>(null);
  const sessions = query.data ?? [];
  const others = sessions.filter((session) => !session.current);

  const run = async () => {
    if (!target) return;
    try {
      if (target === "others") {
        await revokeOthers();
        toast.success(t("othersSignedOut"));
      } else {
        await revoke(target.id);
        toast.success(t("signedOut"));
      }
      await query.refetch();
    } catch (error) {
      toast.error(describeSettingsFailure(error, { not_found: t("alreadyClosed") }).message);
      await query.refetch();
      throw error;
    }
  };

  return (
    <SettingsPanel
      title={t("title")}
      description={t("description")}
      action={
        others.length > 0 ? (
          <Button variant="secondary" size="compact" icon={LogOut} onClick={() => setTarget("others")}>
            {t("signOutOthers")}
          </Button>
        ) : undefined
      }
    >
      {query.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : query.isError ? (
        <ErrorState title={t("unavailableTitle")} description={t("unavailableDescription")} onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : sessions.length === 0 ? (
        <EmptyState icon={Monitor} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <ul className="-my-2 divide-y divide-border">
          {sessions.map((session) => {
            const Icon = deviceIcon(session.device);
            return (
              <li key={session.id} className="flex items-center gap-3 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-foreground-muted">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-body font-medium text-foreground">
                    <span className="truncate">{session.device}</span>
                    {session.current && <Badge tone="success">{t("thisDevice")}</Badge>}
                  </p>
                  <p className="truncate text-meta text-foreground-muted tabular-nums">
                    {[session.location, session.lastActive ? t("activeOn", { date: formatWhen(session.lastActive, locale) }) : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {!session.current && (
                  <Button variant="quiet" size="compact" onClick={() => setTarget(session)}>
                    {t("signOut")}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title={target === "others" ? t("confirmOthersTitle") : t("confirmOneTitle")}
        description={
          target === "others"
            ? t("confirmOthersDescription")
            : t("confirmOneDescription", { device: target?.device ?? "" })
        }
        confirmLabel={t("signOut")}
        confirmIcon={LogOut}
        tone="danger"
        onConfirm={run}
      />
    </SettingsPanel>
  );
}

// ── Sign-ins recorded by the server ──────────────────────────

interface LoginEntry {
  id: string;
  device: string;
  ip: string;
  time: string;
  two_step: boolean;
}

export function LoginHistoryCard() {
  const t = useTranslations("settings.security.history");
  const locale = useLocale();
  const query = useQuery({
    queryKey: ["account", "login-history"],
    queryFn: async () => (await api.get<{ data: LoginEntry[] }>("account/security/login-history")).data,
    staleTime: 60_000,
  });
  return (
    <SettingsPanel title={t("title")} description={t("description")}>
      {query.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : query.isError ? (
        <ErrorState title={t("unavailableTitle")} description={t("unavailableDescription")} onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : query.data.length === 0 ? (
        <EmptyState icon={History} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <ul className="-my-2 divide-y divide-border">
          {query.data.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-body text-foreground">{entry.device}</p>
                <p className="truncate text-meta text-foreground-muted tabular-nums">
                  {entry.ip || t("unknownAddress")}
                  {entry.two_step ? ` · ${t("withCode")}` : ""}
                </p>
              </div>
              <span className="shrink-0 text-meta text-foreground-muted tabular-nums">{formatWhen(entry.time, locale)}</span>
            </li>
          ))}
        </ul>
      )}
    </SettingsPanel>
  );
}

// ── The section ──────────────────────────────────────────────

type SecurityView = "password" | "verification" | "sessions" | "history";

export interface SecuritySectionProps {
  password: PasswordCardProps;
  sessions: SessionsCardProps;
  /** Something said above the blocks (e.g. the account it is). */
  intro?: ReactNode;
}

/**
 * From 1024px the four blocks follow each other. On a phone, the mock-up's
 * list: one line per block, opening it.
 */
export function SecuritySection({ password, sessions, intro }: SecuritySectionProps) {
  const t = useTranslations("settings.security");
  const [view, setView] = useState<SecurityView | null>(null);
  const verification = useLoginVerification();
  const count = sessions.query.data?.length;

  const blocks: Record<SecurityView, ReactNode> = {
    password: <PasswordCard {...password} />,
    verification: <LoginVerificationCard />,
    sessions: <SessionsCard {...sessions} />,
    history: <LoginHistoryCard />,
  };
  const titles: Record<SecurityView, string> = {
    password: t("password.title"),
    verification: t("verification.title"),
    sessions: t("sessions.title"),
    history: t("history.title"),
  };

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {intro}
      <div className="hidden flex-col gap-5 lg:flex">
        {blocks.password}
        {blocks.verification}
        {blocks.sessions}
        {blocks.history}
      </div>

      <div className="lg:hidden">
        {view === null ? (
          <ul className="divide-y divide-border overflow-hidden rounded-panel border border-border bg-surface">
            <li>
              <LinkRow icon={KeyRound} title={t("password.change")} onSelect={() => setView("password")} />
            </li>
            <li>
              <LinkRow
                icon={ShieldCheck}
                title={t("twoFactor")}
                onSelect={() => setView("verification")}
                badge={verification.data ? <Badge tone={verification.data.enabled ? "success" : "danger"}>{verification.data.enabled ? t("enabled") : t("disabled")}</Badge> : undefined}
              />
            </li>
            <li>
              <LinkRow icon={Monitor} title={t("sessions.title")} detail={count === undefined ? undefined : t("sessions.count", { count })} onSelect={() => setView("sessions")} />
            </li>
            <li>
              <LinkRow icon={History} title={t("history.title")} onSelect={() => setView("history")} />
            </li>
          </ul>
        ) : (
          <div className="flex flex-col gap-3">
            <button type="button" onClick={() => setView(null)} className={cn("flex min-h-touch items-center gap-1 self-start rounded-pill pr-3 text-label text-primary hover:bg-brand-subtle")}>
              <ChevronLeft className="size-4" aria-hidden="true" />
              {t("back")}
            </button>
            <h2 className="sr-only">{titles[view]}</h2>
            {blocks[view]}
          </div>
        )}
      </div>
    </div>
  );
}
