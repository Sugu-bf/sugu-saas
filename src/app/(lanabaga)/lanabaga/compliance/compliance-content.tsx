"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, Ban, CheckCircle2, ShieldCheck } from "@/components/icons";
import { Badge, Button, Card, DescriptionList, EmptyState, ErrorState, PageHeader, Skeleton, StatusBadge } from "@/design-system";
import { HistoryList } from "@/features/lanaya/components/application";
import { LanayaPage, Panel, useLanayaDates } from "@/features/lanaya/components/frame";
import { describeLanayaFailure } from "@/features/lanaya/errors";
import { useLanayaMe } from "@/features/lanaya/hooks";

/** What a Lanabaga may and may not do (cahier §1.4 « hors périmètre V1 », §13): said plainly, once. */
const RULES_DO = ["introduce", "officialInvitation", "declareLinks"] as const;
const RULES_DONT = ["collectMoney", "changePayee", "arbitrate", "promise"] as const;

export function ComplianceContent() {
  const t = useTranslations("lanaya");
  const { date } = useLanayaDates();
  const me = useLanayaMe();
  const header = <PageHeader title={t("compliance.title")} description={t("compliance.description")} hideDescriptionOnPhone />;

  if (me.isError) {
    return (
      <LanayaPage>
        {header}
        <Card flush>
          <ErrorState title={t("compliance.loadError")} description={describeLanayaFailure(me.error).message} onRetry={() => me.refetch()} retrying={me.isFetching} />
        </Card>
      </LanayaPage>
    );
  }

  if (!me.data) {
    return (
      <LanayaPage aria-busy>
        {header}
        <Skeleton className="h-60 rounded-panel" />
        <Skeleton className="h-60 rounded-panel" />
      </LanayaPage>
    );
  }

  const { profile, consents, history } = me.data;
  if (!profile) {
    return (
      <LanayaPage>
        {header}
        <Card flush>
          <EmptyState
            icon={ShieldCheck}
            title={t("common.noFile")}
            description={t("compliance.noFileDescription")}
            action={
              <Button asChild variant="primary">
                <Link href="/lanabaga/application">{t("common.startApplication")}</Link>
              </Button>
            }
          />
        </Card>
      </LanayaPage>
    );
  }

  const agreement = profile.agreement;

  return (
    <LanayaPage>
      {header}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel
          title={t("compliance.account.title")}
          description={t("common.fileCode", { code: profile.public_code })}
          actions={
            <Button asChild size="compact" variant="quiet" trailingIcon={ArrowRight}>
              <Link href="/lanabaga/application">{t("compliance.account.seeApplication")}</Link>
            </Button>
          }
        >
          <DescriptionList
            items={[
              { label: t("compliance.account.application"), value: <StatusBadge domain="lanayaApplication" code={profile.application_status.value} /> },
              { label: t("compliance.account.account"), value: <StatusBadge domain="lanayaAccount" code={profile.account_status.value} /> },
              { label: t("compliance.account.identity"), value: <StatusBadge domain="lanayaIdentity" code={profile.identity_status.value} /> },
              { label: t("compliance.account.admittedOn"), value: profile.application_status.value === "approved" ? date(profile.decided_at) : "—" },
            ]}
          />
        </Panel>

        <Panel title={t("compliance.agreement.title")} description={t("compliance.agreement.description")}>
          {agreement ? (
            <DescriptionList
              items={[
                { label: t("compliance.agreement.status"), value: <StatusBadge domain="lanayaAgreement" code={agreement.status.value} /> },
                { label: t("compliance.agreement.reference"), value: agreement.reference },
                { label: t("compliance.agreement.version"), value: agreement.version },
                { label: t("compliance.agreement.signedOn"), value: date(agreement.signed_at) },
                { label: t("compliance.agreement.valid"), value: agreement.valid_until ? t("compliance.agreement.validRange", { from: date(agreement.valid_from), to: date(agreement.valid_until) }) : t("compliance.agreement.validSince", { from: date(agreement.valid_from) }) },
              ]}
            />
          ) : (
            <p className="text-body text-foreground-muted">
              {profile.application_status.value === "approved"
                ? t("compliance.agreement.noneApproved")
                : t("compliance.agreement.noneYet")}
            </p>
          )}
        </Panel>

        <Panel title={t("compliance.consents.title")} description={t("compliance.consents.description")}>
          <ul className="flex flex-col gap-2">
            {consents.map((consent) => (
              <li key={consent.key} className="flex items-start gap-3 rounded-control border border-border p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-body text-foreground">{consent.text}</p>
                  <p className="mt-1 text-meta text-foreground-muted">{t("common.version", { version: consent.version })}</p>
                </div>
                {consent.given ? <Badge tone="success">{t("compliance.consents.given")}</Badge> : <Badge tone="neutral">{t("compliance.consents.notGiven")}</Badge>}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title={t("compliance.rules.title")} description={t("compliance.rules.description")}>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <ul className="flex flex-col gap-2">
              {RULES_DO.map((rule) => (
                <li key={rule} className="flex items-start gap-2 text-body text-foreground">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-icon" aria-hidden="true" />
                  {t(`compliance.rules.do.${rule}`)}
                </li>
              ))}
            </ul>
            <ul className="flex flex-col gap-2">
              {RULES_DONT.map((rule) => (
                <li key={rule} className="flex items-start gap-2 text-body text-foreground">
                  <Ban className="mt-0.5 size-4 shrink-0 text-danger-icon" aria-hidden="true" />
                  {t(`compliance.rules.dont.${rule}`)}
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>

      <Panel title={t("compliance.history.title")} description={t("compliance.history.description")}>
        <HistoryList history={history} />
      </Panel>
    </LanayaPage>
  );
}
