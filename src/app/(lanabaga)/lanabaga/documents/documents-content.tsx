"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { FileText } from "@/components/icons";
import { Alert, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from "@/design-system";
import { DocumentsPanel } from "@/features/lanaya/components/application";
import { LanayaPage } from "@/features/lanaya/components/frame";
import { describeLanayaFailure } from "@/features/lanaya/errors";
import { useLanayaMe } from "@/features/lanaya/hooks";

export function DocumentsContent() {
  const t = useTranslations("lanaya");
  const me = useLanayaMe();
  const header = <PageHeader title={t("documents.title")} description={t("documents.description")} hideDescriptionOnPhone />;

  if (me.isError) {
    return (
      <LanayaPage>
        {header}
        <Card flush>
          <ErrorState title={t("documents.loadError")} description={describeLanayaFailure(me.error).message} onRetry={() => me.refetch()} retrying={me.isFetching} />
        </Card>
      </LanayaPage>
    );
  }

  if (!me.data) {
    return (
      <LanayaPage aria-busy>
        {header}
        <Skeleton className="h-72 rounded-panel" />
      </LanayaPage>
    );
  }

  const profile = me.data.profile;
  if (!profile) {
    return (
      <LanayaPage>
        {header}
        <Card flush>
          <EmptyState
            icon={FileText}
            title={t("common.noFile")}
            description={t("documents.noFileDescription")}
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

  return (
    <LanayaPage>
      {header}
      {!profile.editable && (
        <Alert tone="info" title={t("documents.lockedTitle")}>
          {t("documents.lockedBody")}
        </Alert>
      )}
      <DocumentsPanel me={me.data} editable={profile.editable} title={t("documents.panelTitle")} description={t("documents.panelDescription")} />
    </LanayaPage>
  );
}
