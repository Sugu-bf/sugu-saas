"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Bike, FileText, KeyRound, Plus, Trash2, User, UserPlus } from "@/components/icons";
import {
  Alert,
  Button,
  Checkbox,
  FormErrorSummary,
  FormField,
  IconButton,
  Input,
  PageHeader,
  Select,
  StepActions,
  Stepper,
} from "@/design-system";
import { CourierIdentityFields, CourierVehicleFields } from "@/features/agency/components/courier-fields";
import { AgencyPage } from "@/features/agency/components/page";
import { Panel } from "@/features/agency/components/panel";
import { addCourierDocument } from "@/features/agency/couriers/api";
import { DOCUMENT_TYPES, documentLabel } from "@/features/agency/couriers/contract";
import {
  COURIER_FIELDS,
  COURIER_SERVER_FIELD,
  COURIER_STEPS,
  courierFields,
  courierSteps,
  EMPTY_COURIER_FORM,
  registerRequestOf,
  validateCourierForm,
  type CourierField,
  type CourierForm,
} from "@/features/agency/couriers/courier-form";
import { useRegisterCourier } from "@/features/agency/couriers/hooks";
import { describeAgencyFailure } from "@/features/agency/errors";
import { useOneAtATime } from "@/features/agency/single-flight";
import { agencyText } from "@/features/agency/i18n";
import { useAgencyId } from "@/features/agency/session";

const LIST = "/agency/drivers";
/** The backend takes pictures and PDF up to 5 MB each (AddCourierKycDocumentRequest). */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_DOCUMENTS = 4;

type Errors = Partial<Record<CourierField, string>>;

interface PendingDocument {
  key: number;
  type: string;
  number: string;
  expiresOn: string;
  file: File | null;
  error: string | null;
}

/** What is wrong with the file of a document row, or null. A row without a file is not sent. */
function fileProblem(file: File | null, locale: string): string | null {
  if (!file) return null;
  const t = agencyText(locale);
  if (file.size > MAX_FILE_BYTES) return t("courierForm.create.fileTooLarge");
  return /\.(jpe?g|png|pdf)$/i.test(file.name) ? null : t("courierForm.create.fileFormats");
}

export function CreateDriverForm() {
  const router = useRouter();
  const agencyId = useAgencyId();
  const register = useRegisterCourier();
  const t = useTranslations("agency.courierForm.create");
  const locale = useLocale();
  const steps = courierSteps(locale);
  const documentTypes = DOCUMENT_TYPES.map((value) => ({ value, label: documentLabel(value, locale) }));
  const [form, setForm] = useState<CourierForm>(EMPTY_COURIER_FORM);
  const [stepIndex, setStepIndex] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [documents, setDocuments] = useState<PendingDocument[]>([]);
  const [uploading, setUploading] = useState(false);
  const sequence = useRef(0);
  const top = useRef<HTMLDivElement>(null);

  const step = COURIER_STEPS[stepIndex];
  const errorSteps = [...new Set(Object.keys(errors).map((name) => COURIER_FIELDS[name as CourierField].step))];
  const busy = register.isPending || uploading;

  const set = <Field extends CourierField>(name: Field, value: CourierForm[Field]) => {
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!(name in current)) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  };

  function showErrors(found: Errors) {
    setErrors(found);
    const first = COURIER_STEPS.findIndex((candidate) => Object.keys(found).some((name) => COURIER_FIELDS[name as CourierField].step === candidate.id));
    if (first >= 0) setStepIndex(first);
    top.current?.scrollIntoView({ block: "start" });
  }

  function goTo(index: number) {
    setStepIndex(index);
    top.current?.scrollIntoView({ block: "start" });
  }

  function next() {
    const found = validateCourierForm(form, "register", step.id, undefined, locale);
    if (Object.keys(found).length > 0) showErrors(found);
    else {
      setErrors({});
      goTo(stepIndex + 1);
    }
  }

  const patchDocument = (key: number, patch: Partial<PendingDocument>) =>
    setDocuments((current) => current.map((document) => (document.key === key ? { ...document, ...patch } : document)));

  // One at a time: a second click joins the registration under way.
  const submit = useOneAtATime(async () => {
    const found = validateCourierForm(form, "register", undefined, undefined, locale);
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    // A file that the server would refuse is said before the account is created.
    const checked = documents.map((document) => ({ ...document, error: fileProblem(document.file, locale) }));
    if (checked.some((document) => document.error)) {
      setDocuments(checked);
      return;
    }

    let courierId: string;
    try {
      ({ courierId } = await register.mutateAsync(registerRequestOf(form)));
    } catch (error) {
      const failure = describeAgencyFailure(error, locale);
      const fromServer: Errors = {};
      for (const [name, message] of Object.entries(failure.fields)) {
        const local = COURIER_SERVER_FIELD[name];
        if (local) fromServer[local] = message;
      }
      if (Object.keys(fromServer).length > 0) showErrors(fromServer);
      toast.error(failure.message);
      return;
    }

    // The account exists. Its documents follow, one by one: one that fails does not undo the others.
    const toSend = checked.filter((document) => document.file);
    let failed = 0;
    if (toSend.length > 0 && agencyId) {
      setUploading(true);
      for (const document of toSend) {
        try {
          await addCourierDocument(agencyId, courierId, {
            type: document.type,
            name: documentLabel(document.type, locale),
            number: document.number.trim() || undefined,
            expiresOn: document.expiresOn || undefined,
            file: document.file!,
          });
        } catch {
          failed += 1;
        }
      }
      setUploading(false);
    }

    const name = `${form.firstName.trim()} ${form.lastName.trim()}`;
    if (failed > 0) {
      toast.warning(t("savedWithFailures", { name, count: failed }));
    } else {
      toast.success(t("saved", { name }));
    }
    router.push(`${LIST}/${courierId}${toSend.length > 0 || failed > 0 ? "#pieces" : ""}`);
  });

  return (
    <AgencyPage className="max-w-3xl">
      <div ref={top} className="scroll-mt-4" />
      <PageHeader
        title={t("title")}
        description={t("description")}
        back={{ label: t("backToList"), href: LIST }}
      />

      <Stepper steps={steps} currentStep={stepIndex} errorSteps={errorSteps} label={t("stepsLabel")} />

      <FormErrorSummary errors={errors as Record<string, string>} fields={courierFields(locale)} />

      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (stepIndex === COURIER_STEPS.length - 1) void submit();
          else next();
        }}
      >
        {step.id === "identity" && (
          <Panel title={t("identityTitle")} icon={User} tone="info" description={t("identityDescription")}>
            <CourierIdentityFields form={form} set={set} errors={errors} mode="register" />
          </Panel>
        )}

        {step.id === "vehicle" && (
          <Panel title={t("vehicleTitle")} icon={Bike} description={t("vehicleDescription")}>
            <CourierVehicleFields form={form} set={set} errors={errors} mode="register" />
          </Panel>
        )}

        {step.id === "access" && (
          <>
            <Panel
              title={t("documentsTitle")}
              icon={FileText}
              tone="warning"
              description={t("documentsDescription")}
            >
              <div className="flex flex-col gap-3">
                {documents.length === 0 && <p className="text-body text-foreground-muted">{t("noDocuments")}</p>}
                {documents.map((document, index) => (
                  <fieldset key={document.key} className="flex flex-col gap-3 rounded-control border border-border p-3" disabled={busy}>
                    <legend className="sr-only">{t("documentLegend", { number: index + 1 })}</legend>
                    <div className="flex items-start gap-2">
                      <div className="grid min-w-0 flex-1 gap-3 md:grid-cols-3">
                        <FormField label={t("documentType")}>
                          <Select value={document.type} onChange={(event) => patchDocument(document.key, { type: event.target.value })} options={documentTypes} />
                        </FormField>
                        <FormField label={t("documentNumber")}>
                          <Input value={document.number} onChange={(event) => patchDocument(document.key, { number: event.target.value })} maxLength={100} autoComplete="off" />
                        </FormField>
                        <FormField label={t("expiresOn")}>
                          <Input type="date" value={document.expiresOn} onChange={(event) => patchDocument(document.key, { expiresOn: event.target.value })} />
                        </FormField>
                      </div>
                      <IconButton icon={Trash2} label={t("removeDocument", { number: index + 1 })} className="mt-6" onClick={() => setDocuments((current) => current.filter((entry) => entry.key !== document.key))} />
                    </div>
                    {/* A native file field: wired to its label and error by hand. */}
                    <FormField
                      id={`courier-document-file-${document.key}`}
                      label={t("file")}
                      error={document.error}
                      hint={document.file ? undefined : t("noFileHint")}
                    >
                      <input
                        id={`courier-document-file-${document.key}`}
                        type="file"
                        aria-invalid={document.error ? true : undefined}
                        aria-describedby={document.error ? `courier-document-file-${document.key}-error` : undefined}
                        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                        onChange={(event) => {
                          const file = event.target.files?.[0] ?? null;
                          patchDocument(document.key, { file, error: fileProblem(file, locale) });
                        }}
                        className="block w-full text-body text-foreground file:mr-3 file:h-control file:cursor-pointer file:rounded-button file:border file:border-solid file:border-border-strong file:bg-surface file:px-3 file:text-label file:font-medium file:text-foreground hover:file:bg-surface-subtle"
                      />
                    </FormField>
                  </fieldset>
                ))}
                {documents.length < MAX_DOCUMENTS && (
                  <Button
                    icon={Plus}
                    className="self-start"
                    disabled={busy}
                    onClick={() =>
                      setDocuments((current) => [
                        ...current,
                        { key: (sequence.current += 1), type: current.some((entry) => entry.type === "id_card") ? "driver_license" : "id_card", number: "", expiresOn: "", file: null, error: null },
                      ])
                    }
                  >
                    {t("addDocument")}
                  </Button>
                )}
              </div>
            </Panel>

            <Panel title={t("accessTitle")} icon={KeyRound} tone="neutral">
              <div className="flex flex-col gap-4">
                <p className="text-body text-foreground">
                  {t("accessText")}
                </p>
                <div id={COURIER_FIELDS.sendInvitation.id}>
                  <Checkbox
                    checked={form.sendInvitation}
                    onChange={(event) => set("sendInvitation", event.target.checked)}
                    disabled={form.email.trim() === "" || busy}
                    label={t("inviteLabel")}
                    description={form.email.trim() === "" ? t("inviteNeedsEmail") : t("inviteSentTo", { email: form.email.trim() })}
                  />
                  {errors.sendInvitation && (
                    <p role="alert" className="mt-1 text-meta text-danger-fg">
                      {errors.sendInvitation}
                    </p>
                  )}
                </div>
                <Alert tone="info" title={t("toVerifyTitle")}>
                  {t("toVerifyText")}
                </Alert>
              </div>
            </Panel>
          </>
        )}

        <StepActions
          isFirstStep={stepIndex === 0}
          isLastStep={stepIndex === COURIER_STEPS.length - 1}
          onPrevious={() => goTo(stepIndex - 1)}
          onNext={next}
          onSubmit={submit}
          submitLabel={t("submit")}
          submitIcon={UserPlus}
          submitting={busy}
          sticky
        />
      </form>
    </AgencyPage>
  );
}
