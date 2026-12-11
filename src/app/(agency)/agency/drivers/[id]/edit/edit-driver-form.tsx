"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Bike, Check, User } from "@/components/icons";
import { Button, ErrorState, FormActions, FormErrorSummary, PageHeader, Skeleton } from "@/design-system";
import { CourierIdentityFields, CourierVehicleFields } from "@/features/agency/components/courier-fields";
import { AgencyPage } from "@/features/agency/components/page";
import { Panel } from "@/features/agency/components/panel";
import type { Courier } from "@/features/agency/couriers/contract";
import {
  COURIER_SERVER_FIELD,
  courierFields,
  courierFormOf,
  updateRequestOf,
  validateCourierForm,
  type CourierField,
  type CourierForm,
} from "@/features/agency/couriers/courier-form";
import { useCourier, useCourierAction } from "@/features/agency/couriers/hooks";
import { describeAgencyFailure } from "@/features/agency/errors";
import { useOneAtATime } from "@/features/agency/single-flight";

const LIST = "/agency/drivers";

type Errors = Partial<Record<CourierField, string>>;

/**
 * The record of a courier: who he is, how to reach him, what he rides. His
 * account (pause, suspension, documents, rate) is handled from his page.
 */
export function EditDriverForm({ id }: { id: string }) {
  const query = useCourier(id);
  const t = useTranslations("agency.courierForm.edit");
  const locale = useLocale();

  if (query.isError) {
    const failure = describeAgencyFailure(query.error, locale);
    return (
      <AgencyPage className="max-w-3xl">
        <PageHeader title={t("title")} back={{ label: t("backToList"), href: LIST }} />
        <div className="rounded-panel border border-border bg-surface">
          <ErrorState
            title={failure.kind === "not_found" ? t("notFound") : t("loadFailed")}
            description={failure.message}
            onRetry={failure.kind === "not_found" ? undefined : () => query.refetch()}
            retrying={query.isFetching}
          />
        </div>
      </AgencyPage>
    );
  }

  if (!query.isSuccess) {
    return (
      <AgencyPage className="max-w-3xl" aria-busy>
        <p role="status" className="sr-only">
          {t("loading")}
        </p>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-80 rounded-panel" />
        <Skeleton className="h-64 rounded-panel" />
      </AgencyPage>
    );
  }

  // Mounted once the record is there: the form starts from it, and a later refetch does not undo what is being typed.
  return <EditDriverFields courier={query.data.courier} />;
}

function EditDriverFields({ courier }: { courier: Courier }) {
  const router = useRouter();
  const action = useCourierAction();
  const t = useTranslations("agency.courierForm.edit");
  const locale = useLocale();
  const [form, setForm] = useState<CourierForm>(() => courierFormOf(courier));
  const [errors, setErrors] = useState<Errors>({});
  const top = useRef<HTMLDivElement>(null);
  const page = `${LIST}/${courier.id}`;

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
    top.current?.scrollIntoView({ block: "start" });
  }

  async function saving() {
    const found = validateCourierForm(form, "edit", undefined, undefined, locale);
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    try {
      await action.mutateAsync({ type: "update", id: courier.id, request: updateRequestOf(form) });
      toast.success(t("saved"));
      router.push(page);
    } catch (error) {
      const failure = describeAgencyFailure(error, locale);
      const fromServer: Errors = {};
      for (const [name, message] of Object.entries(failure.fields)) {
        const local = COURIER_SERVER_FIELD[name];
        if (local) fromServer[local] = message;
      }
      if (Object.keys(fromServer).length > 0) showErrors(fromServer);
      toast.error(failure.message);
    }
  }
  // One at a time: a second click joins the saving under way.
  const save = useOneAtATime(saving);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    void save();
  }

  return (
    <AgencyPage className="max-w-3xl">
      <div ref={top} className="scroll-mt-4" />
      <PageHeader
        title={t("titleOf", { name: courier.name })}
        description={t("description")}
        back={{ label: t("backToProfile"), href: page }}
      />

      <FormErrorSummary errors={errors as Record<string, string>} fields={courierFields(locale)} />

      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Panel title={t("identityPanel")} icon={User} tone="info">
          <CourierIdentityFields form={form} set={set} errors={errors} mode="edit" />
        </Panel>

        <Panel title={t("vehiclePanel")} icon={Bike}>
          <CourierVehicleFields form={form} set={set} errors={errors} mode="edit" />
        </Panel>

        <FormActions sticky>
          <Button asChild disabled={action.isPending}>
            <Link href={page}>{t("cancel")}</Link>
          </Button>
          <Button type="submit" variant="primary" icon={Check} loading={action.isPending}>
            {t("save")}
          </Button>
        </FormActions>
      </form>
    </AgencyPage>
  );
}
