"use client";

import { useState } from "react";
import { useIsMutating } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, Clock, FileSignature, LayoutDashboard, Save, Send, Undo2 } from "@/components/icons";
import { Alert, Badge, Button, Card, ConfirmDialog, ErrorState, FormActions, FormField, Input, PageHeader, Select, Skeleton, StatusBadge, Stepper, Textarea, type StepDefinition } from "@/design-system";
import { useSession } from "@/features/auth";
import { ConsentList, DocumentsPanel, HistoryList, ProvisionalNotice, TagInput, documentsProgress } from "@/features/lanaya/components/application";
import { LanayaPage, Panel, useLanayaDates, useLanayaOptions } from "@/features/lanaya/components/frame";
import { PhoneInput } from "@/features/lanaya/components/network";
import type { ApplicationInput, LanayaMe } from "@/features/lanaya/contract";
import { describeLanayaFailure } from "@/features/lanaya/errors";
import type { LanayaT } from "@/features/lanaya/i18n";
import { intlLocale } from "@/i18n/locales";
import { LANAYA_UPLOAD_MUTATION_KEY, useLanayaMe, useSaveApplication, useStartApplication, useSubmitApplication, useWithdrawApplication } from "@/features/lanaya/hooks";

// ============================================================
// Candidature Lanabaga (maquette 7), in the order of the mission:
// Profil, Identité, Références, Validation, then the agreement, which
// comes only after the admission. The candidate never sets a state
// other than "submitted" and "withdrawn": the server decides the rest.
// ============================================================

const STEP_IDS = ["profile", "identity", "references", "validation", "agreement"] as const;

const stepsOf = (t: LanayaT): StepDefinition[] => STEP_IDS.map((id) => ({ id, label: t(`application.steps.${id}`) }));

interface ProfileDraft {
  country_code: string;
  city: string;
  specialties: string[];
  experience_band: string;
  structure_name: string;
  conflicts_declared: string;
}

interface ReferenceDraft {
  full_name: string;
  company: string;
  phone: string;
  relation: string;
}

/** "BF" → "Burkina Faso", in the language of the screen. */
function countryName(code: string, locale: string): string {
  try {
    const regions = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames([intlLocale(locale)], { type: "region" }) : null;
    return regions?.of(code) ?? code;
  } catch {
    return code;
  }
}

const EMPTY_REFERENCE: ReferenceDraft = { full_name: "", company: "", phone: "", relation: "" };

function profileErrors(draft: ProfileDraft, needCountry: boolean, t: LanayaT): Record<string, string> {
  const errors: Record<string, string> = {};
  if (needCountry && !draft.country_code) errors.country_code = t("application.errors.country");
  if (draft.city.trim().length < 2) errors.city = t("application.errors.city");
  if (draft.specialties.length === 0) errors.specialties = t("application.errors.specialties");
  if (!draft.experience_band) errors.experience_band = t("application.errors.experience");
  return errors;
}

const referenceComplete = (reference: ReferenceDraft) =>
  reference.full_name.trim().length >= 2 && reference.company.trim().length >= 2 && reference.phone.trim().length >= 6 && reference.relation !== "";

function toInput(draft: ProfileDraft): ApplicationInput {
  return {
    city: draft.city.trim(),
    specialties: draft.specialties,
    experience_band: draft.experience_band || null,
    structure_name: draft.structure_name.trim() || null,
    conflicts_declared: draft.conflicts_declared.trim() || null,
  };
}

/** Share of what the submission requires that the server already holds. */
function completion(me: LanayaMe): number {
  const profile = me.profile;
  if (!profile) return 0;
  const documents = documentsProgress(me);
  const fields = [profile.city.length >= 2, profile.specialties.length > 0, Boolean(profile.experience_band)];
  const references = Math.min(me.references.length, me.requirements.references);
  const consents = me.consents.filter((consent) => consent.given).length;
  const total = fields.length + documents.total + me.requirements.references + me.consents.length;
  const done = fields.filter(Boolean).length + documents.done + references + consents;
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

export function ApplicationContent() {
  const t = useTranslations("lanaya");
  const me = useLanayaMe();

  if (me.isError) {
    return (
      <LanayaPage>
        <PageHeader title={t("application.title")} description={t("application.description")} hideDescriptionOnPhone />
        <Card flush>
          <ErrorState title={t("application.loadError")} description={describeLanayaFailure(me.error).message} onRetry={() => me.refetch()} retrying={me.isFetching} />
        </Card>
      </LanayaPage>
    );
  }

  if (!me.data) {
    return (
      <LanayaPage aria-busy>
        <p role="status" className="sr-only">
          {t("application.loading")}
        </p>
        <Skeleton className="h-9 w-80" />
        <Skeleton className="h-16 rounded-panel" />
        <Skeleton className="h-96 rounded-panel" />
      </LanayaPage>
    );
  }

  const profile = me.data.profile;
  if (!profile) return <StartApplication me={me.data} />;
  if (profile.editable) return <ApplicationWizard key={profile.id} me={me.data} />;
  return <ApplicationStatusView me={me.data} />;
}

// ── Account facts (read only) ────────────────────────────────

function AccountFields() {
  const t = useTranslations("lanaya.application.fields");
  const { data: user } = useSession();
  return (
    <>
      <FormField label={t("fullName")} hint={t("fromAccount")}>
        <Input value={user?.name ?? ""} readOnly disabled />
      </FormField>
      <FormField label={t("email")} hint={t("fromAccount")}>
        <Input value={user?.email ?? ""} readOnly disabled />
      </FormField>
    </>
  );
}

function ProfileFields({ draft, set, errors, countries, countryLocked, countryName }: { draft: ProfileDraft; set: <K extends keyof ProfileDraft>(field: K, value: ProfileDraft[K]) => void; errors: Record<string, string>; countries: { code: string; name: string }[]; countryLocked: boolean; countryName?: string }) {
  const t = useTranslations("lanaya.application.fields");
  const options = useLanayaOptions();
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <AccountFields />
      <FormField label={t("city")} required error={errors.city}>
        <Input value={draft.city} onChange={(e) => set("city", e.target.value)} maxLength={100} placeholder={t("cityPlaceholder")} autoComplete="address-level2" />
      </FormField>
      <FormField label={t("country")} required error={errors.country_code} hint={countryLocked ? t("countryLocked") : t("countryOpen")}>
        {countryLocked ? (
          <Input value={countryName ?? draft.country_code} readOnly disabled />
        ) : (
          <Select value={draft.country_code} onChange={(e) => set("country_code", e.target.value)} options={countries.map((country) => ({ value: country.code, label: country.name }))} placeholder={t("countryPlaceholder")} />
        )}
      </FormField>
      <FormField label={t("specialties")} required error={errors.specialties} hint={t("specialtiesHint")} className="md:col-span-2">
        <TagInput value={draft.specialties} onChange={(next) => set("specialties", next)} invalid={Boolean(errors.specialties)} />
      </FormField>
      <FormField label={t("experience")} required error={errors.experience_band}>
        <Select value={draft.experience_band} onChange={(e) => set("experience_band", e.target.value)} options={options.experience} placeholder={t("choose")} />
      </FormField>
      <FormField label={t("structure")} error={errors.structure_name} hint={t("structureHint")}>
        <Input value={draft.structure_name} onChange={(e) => set("structure_name", e.target.value)} maxLength={150} />
      </FormField>
      <FormField label={t("conflicts")} error={errors.conflicts_declared} hint={t("conflictsHint")} className="md:col-span-2">
        <Textarea value={draft.conflicts_declared} onChange={(e) => set("conflicts_declared", e.target.value)} maxLength={1000} rows={3} />
      </FormField>
    </div>
  );
}

function AgreementCard() {
  const t = useTranslations("lanaya.application.agreementCard");
  return (
    <Card className="flex flex-wrap items-center gap-4">
      <FileSignature className="size-6 shrink-0 text-foreground-subtle" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-section-title text-foreground">{t("title")}</h2>
        <p className="mt-0.5 text-body text-foreground-muted">{t("body")}</p>
      </div>
      <Badge tone="neutral" icon={Clock}>
        {t("badge")}
      </Badge>
    </Card>
  );
}

// ── No application yet ───────────────────────────────────────

function StartApplication({ me }: { me: LanayaMe }) {
  const t = useTranslations("lanaya");
  const start = useStartApplication();
  const [draft, setDraft] = useState<ProfileDraft>({ country_code: me.countries.length === 1 ? me.countries[0].code : "", city: "", specialties: [], experience_band: "", structure_name: "", conflicts_declared: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof ProfileDraft>(field: K, value: ProfileDraft[K]) => setDraft((current) => ({ ...current, [field]: value }));

  async function submit() {
    const found = profileErrors(draft, true, t);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    try {
      await start.mutateAsync({ ...toInput(draft), country_code: draft.country_code });
      toast.success(t("application.started"));
    } catch (error) {
      const failure = describeLanayaFailure(error);
      setErrors(failure.fields);
      toast.error(failure.message);
    }
  }

  return (
    <LanayaPage className="pb-4">
      <PageHeader title={t("application.title")} description={t("application.description")} hideDescriptionOnPhone />
      <Stepper steps={stepsOf(t)} currentStep={0} label={t("application.stepperLabel")} />
      {me.countries.length === 0 ? (
        <Alert tone="info" title={t("application.closedTitle")}>
          {t("application.closedBody")}
        </Alert>
      ) : (
        <>
          <Panel title={t("application.profile.title")} description={t("application.profile.description")}>
            <ProfileFields draft={draft} set={set} errors={errors} countries={me.countries} countryLocked={false} />
          </Panel>
          <AgreementCard />
          <ProvisionalNotice />
          <FormActions sticky>
            <Button variant="primary" trailingIcon={ArrowRight} loading={start.isPending} onClick={submit}>
              {t("common.startApplication")}
            </Button>
          </FormActions>
        </>
      )}
    </LanayaPage>
  );
}

// ── Draft, or a complement asked by SUGU ─────────────────────

function ApplicationWizard({ me }: { me: LanayaMe }) {
  const t = useTranslations("lanaya");
  const locale = useLocale();
  const options = useLanayaOptions();
  const steps = stepsOf(t);
  const profile = me.profile!;
  const save = useSaveApplication();
  const submitApplication = useSubmitApplication();
  // An upload still running in a document row must finish before the next step.
  const uploading = useIsMutating({ mutationKey: LANAYA_UPLOAD_MUTATION_KEY }) > 0;
  const requiredReferences = Math.max(me.requirements.references, 0);

  const [draft, setDraft] = useState<ProfileDraft>({
    country_code: profile.country_code,
    city: profile.city,
    specialties: profile.specialties,
    experience_band: profile.experience_band ?? "",
    structure_name: profile.structure_name ?? "",
    conflicts_declared: profile.conflicts_declared ?? "",
  });
  const [references, setReferences] = useState<ReferenceDraft[]>(() =>
    Array.from({ length: Math.max(requiredReferences, me.references.length) }, (_, index) => {
      const saved = me.references[index];
      return saved ? { full_name: saved.full_name, company: saved.company, phone: saved.phone, relation: saved.relation.value } : EMPTY_REFERENCE;
    }),
  );
  const [consents, setConsents] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState(() => {
    if (Object.keys(profileErrors(draft, false, t)).length > 0) return 0;
    const documents = documentsProgress(me);
    if (documents.done < documents.total) return 1;
    if (me.references.length < requiredReferences) return 2;
    return 3;
  });

  const set = <K extends keyof ProfileDraft>(field: K, value: ProfileDraft[K]) => setDraft((current) => ({ ...current, [field]: value }));
  const setReference = (index: number, field: keyof ReferenceDraft, value: string) =>
    setReferences((current) => current.map((reference, i) => (i === index ? { ...reference, [field]: value } : reference)));

  const documents = documentsProgress(me);
  const percent = completion(me);

  async function persist(): Promise<boolean> {
    try {
      await save.mutateAsync({ ...toInput(draft), references: references.filter(referenceComplete).map((r) => ({ ...r, full_name: r.full_name.trim(), company: r.company.trim(), phone: r.phone.trim() })) });
      return true;
    } catch (error) {
      const failure = describeLanayaFailure(error);
      setErrors(failure.fields);
      toast.error(failure.message);
      return false;
    }
  }

  function stepErrors(index: number): Record<string, string> {
    if (index === 0) return profileErrors(draft, false, t);
    if (index === 1 && documents.done < documents.total) return { documents: t("application.errors.documents") };
    if (index === 2) {
      const found: Record<string, string> = {};
      references.forEach((reference, i) => {
        if (i < requiredReferences && !referenceComplete(reference)) found[`reference_${i}`] = t("application.errors.reference", { index: i + 1 });
      });
      return found;
    }
    if (index === 3) {
      const missing = me.consents.filter((consent) => !consent.given && !consents[consent.key]);
      if (missing.length > 0) return { consents: t("application.errors.consents") };
    }
    return {};
  }

  async function saveDraft() {
    if (await persist()) toast.success(t("application.draftSaved"));
  }

  async function next() {
    if (uploading) return;
    const found = stepErrors(step);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (step === 0 || step === 2) {
      if (!(await persist())) return;
    }
    setStep((current) => Math.min(current + 1, 3));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit() {
    // Every step, not only the last one: a box ticked does not make up for a missing document.
    for (const index of [0, 1, 2, 3]) {
      const found = stepErrors(index);
      if (Object.keys(found).length > 0) {
        setErrors(found);
        setStep(index);
        return;
      }
    }
    if (!(await persist())) return;
    try {
      await submitApplication.mutateAsync(Object.fromEntries(me.consents.map((consent) => [consent.key, true])));
      toast.success(t("application.submitted"));
    } catch (error) {
      toast.error(describeLanayaFailure(error).message);
    }
  }

  const infoRequested = profile.application_status.value === "info_requested";

  return (
    <LanayaPage className="pb-4">
      <PageHeader
        title={t("application.title")}
        titleAddon={<Badge tone={percent === 100 ? "success" : "info"}>{t("application.completion", { percent })}</Badge>}
        description={t("application.description")}
        hideDescriptionOnPhone
      />

      {infoRequested && (
        <Alert tone="warning" title={t("application.infoRequestedTitle")}>
          {profile.decision_note ?? t("application.infoRequestedBody")}
        </Alert>
      )}

      <Stepper
        steps={steps}
        currentStep={step}
        completedSteps={[0, 1, 2].filter((index) => index !== step && Object.keys(stepErrors(index)).length === 0).map((index) => steps[index].id)}
        label={t("application.stepperLabel")}
        onStepSelect={(index) => {
          setErrors({});
          setStep(index);
        }}
      />

      {step === 0 && (
        <Panel title={t("application.profile.title")} description={t("application.profile.description")}>
          <ProfileFields draft={draft} set={set} errors={errors} countries={[]} countryLocked countryName={countryName(profile.country_code, locale)} />
        </Panel>
      )}

      {step === 1 && (
        <>
          {errors.documents && <Alert tone="danger" title={errors.documents} />}
          <DocumentsPanel me={me} editable />
        </>
      )}

      {step === 2 && (
        <Panel title={t("application.references.title")} description={t("application.references.description", { count: requiredReferences })}>
          {requiredReferences === 0 && references.length === 0 ? (
            <p className="text-body text-foreground-muted">{t("application.references.none")}</p>
          ) : (
            <div className="grid gap-3 xl:grid-cols-2">
              {references.map((reference, index) => {
                const saved = me.references[index];
                return (
                  <fieldset key={index} className="rounded-control border border-border p-3">
                    <legend className="flex items-center gap-2 px-1 text-body font-semibold text-foreground">
                      {t("application.references.legend", { index: index + 1 })}
                      {saved ? <StatusBadge domain="lanayaReference" code={saved.verification_status.value} /> : <Badge tone="warning">{t("application.toComplete")}</Badge>}
                    </legend>
                    {errors[`reference_${index}`] && <p className="mb-2 text-label font-normal text-danger-fg">{errors[`reference_${index}`]}</p>}
                    <div className="grid gap-3 md:grid-cols-2">
                      <FormField label={t("application.fields.fullName")} required>
                        <Input value={reference.full_name} onChange={(e) => setReference(index, "full_name", e.target.value)} maxLength={150} autoComplete="off" />
                      </FormField>
                      <FormField label={t("application.references.company")} required>
                        <Input value={reference.company} onChange={(e) => setReference(index, "company", e.target.value)} maxLength={150} autoComplete="off" />
                      </FormField>
                      <FormField label={t("application.references.phone")} required>
                        <PhoneInput value={reference.phone} onChange={(e) => setReference(index, "phone", e.target.value)} maxLength={30} />
                      </FormField>
                      <FormField label={t("application.references.relation")} required>
                        <Select value={reference.relation} onChange={(e) => setReference(index, "relation", e.target.value)} options={options.relations} placeholder={t("application.fields.choose")} />
                      </FormField>
                    </div>
                  </fieldset>
                );
              })}
            </div>
          )}
        </Panel>
      )}

      {step === 3 && (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Panel title={t("application.recap.title")} description={t("application.recap.description")}>
            <ul className="flex flex-col gap-2 text-body">
              <RecapRow done={Object.keys(profileErrors(draft, false, t)).length === 0} label={t("application.profile.title")} onEdit={() => setStep(0)} />
              <RecapRow done={documents.done === documents.total} label={t("application.recap.documents", { done: documents.done, total: documents.total })} onEdit={() => setStep(1)} />
              <RecapRow done={references.filter(referenceComplete).length >= requiredReferences} label={t("application.recap.references", { done: Math.min(references.filter(referenceComplete).length, requiredReferences), total: requiredReferences })} onEdit={() => setStep(2)} />
            </ul>
          </Panel>
          <Panel title={t("compliance.consents.title")} description={t("application.consentsDescription")}>
            {errors.consents && <p className="mb-2 text-label font-normal text-danger-fg">{errors.consents}</p>}
            <ConsentList consents={me.consents} checked={consents} onChange={(key, value) => setConsents((current) => ({ ...current, [key]: value }))} disabled={submitApplication.isPending} />
          </Panel>
        </div>
      )}

      <AgreementCard />
      <ProvisionalNotice />

      <FormActions sticky>
        {step > 0 && (
          <Button variant="quiet" onClick={() => setStep((current) => current - 1)} disabled={save.isPending || submitApplication.isPending} className="max-md:hidden">
            {t("application.actions.previous")}
          </Button>
        )}
        <Button icon={Save} onClick={saveDraft} loading={save.isPending && !submitApplication.isPending} disabled={submitApplication.isPending}>
          {/* Beside « Soumettre ma candidature », the long label does not fit a 375 px phone. */}
          <span className="sm:hidden">{t("application.actions.save")}</span>
          <span className="max-sm:hidden">{t("application.actions.saveDraft")}</span>
        </Button>
        {step < 3 ? (
          <Button variant="primary" trailingIcon={ArrowRight} onClick={next} loading={save.isPending || uploading}>
            {uploading ? t("application.actions.uploading") : t("application.actions.continue")}
          </Button>
        ) : step === 3 ? (
          <Button variant="primary" icon={Send} onClick={submit} loading={submitApplication.isPending}>
            {t("application.actions.submit")}
          </Button>
        ) : (
          <Button variant="primary" icon={Send} onClick={() => setStep(3)}>
            {t("application.actions.backToValidation")}
          </Button>
        )}
      </FormActions>
    </LanayaPage>
  );
}

function RecapRow({ done, label, onEdit }: { done: boolean; label: string; onEdit: () => void }) {
  const t = useTranslations("lanaya.application");
  return (
    <li className="flex items-center justify-between gap-3 rounded-control border border-border p-3">
      <span className="flex min-w-0 items-center gap-2">
        <Badge tone={done ? "success" : "warning"}>{done ? t("complete") : t("toComplete")}</Badge>
        <span className="min-w-0 text-foreground">{label}</span>
      </span>
      <Button size="compact" variant="quiet" onClick={onEdit}>
        {t("actions.edit")}
      </Button>
    </li>
  );
}

// ── Submitted, decided, withdrawn ────────────────────────────

function ApplicationStatusView({ me }: { me: LanayaMe }) {
  const t = useTranslations("lanaya");
  const { date } = useLanayaDates();
  const steps = stepsOf(t);
  const profile = me.profile!;
  const withdraw = useWithdrawApplication();
  const [confirming, setConfirming] = useState(false);
  const status = profile.application_status.value;
  const canWithdraw = status === "submitted" || status === "in_review";
  const stepIndex = status === "approved" ? 4 : 3;

  async function confirmWithdraw() {
    try {
      await withdraw.mutateAsync();
      toast.success(t("application.withdrawn"));
    } catch (error) {
      toast.error(describeLanayaFailure(error).message);
      throw error;
    }
  }

  return (
    <LanayaPage>
      <PageHeader
        title={t("application.title")}
        titleAddon={<StatusBadge domain="lanayaApplication" code={status} />}
        description={profile.submitted_at ? t("application.fileSubmitted", { code: profile.public_code, date: date(profile.submitted_at) }) : t("application.fileOnly", { code: profile.public_code })}
        moreActions={canWithdraw ? [{ label: t("application.withdraw.action"), icon: Undo2, onSelect: () => setConfirming(true), tone: "danger" }] : []}
      />

      <Stepper steps={steps} currentStep={stepIndex} completedSteps={steps.slice(0, stepIndex).map((s) => s.id)} label={t("application.stepperLabel")} />

      <StatusAlert me={me} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <DocumentsPanel me={me} editable={false} title={t("documents.panelTitle")} description={t("application.documentsDescription")} />
        <Panel title={t("compliance.history.title")} description={t("compliance.history.description")}>
          <HistoryList history={me.history} />
        </Panel>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("application.withdraw.title")}
        description={t("application.withdraw.description")}
        confirmLabel={t("application.withdraw.action")}
        confirmIcon={Undo2}
        tone="danger"
        onConfirm={confirmWithdraw}
      />
    </LanayaPage>
  );
}

function StatusAlert({ me }: { me: LanayaMe }) {
  const t = useTranslations("lanaya.application.status");
  const profile = me.profile!;
  switch (profile.application_status.value) {
    case "submitted":
    case "in_review":
      return (
        <Alert tone="info" title={t("inReviewTitle")}>
          {t("inReviewBody")}
        </Alert>
      );
    case "approved":
      return profile.can_work ? (
        <Alert
          tone="success"
          title={t("activeTitle")}
          actions={
            <Button asChild size="compact" variant="primary" icon={LayoutDashboard}>
              <Link href="/lanabaga/dashboard">{t("openDashboard")}</Link>
            </Button>
          }
        >
          {t("activeBody")}
        </Alert>
      ) : profile.account_status.value === "suspended" ? (
        <Alert tone="danger" title={t("suspendedTitle")}>
          {t("suspendedBody")}
        </Alert>
      ) : (
        <Alert tone="success" title={t("approvedTitle")}>
          {t("approvedBody")}
        </Alert>
      );
    case "rejected":
      return (
        <Alert tone="danger" title={t("rejectedTitle")}>
          {profile.decision_note ?? t("rejectedBody")}
        </Alert>
      );
    case "withdrawn":
      return (
        <Alert tone="info" title={t("withdrawnTitle")}>
          {t("withdrawnBody")}
        </Alert>
      );
    default:
      return null;
  }
}
