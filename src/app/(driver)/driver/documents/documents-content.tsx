"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { FilePlus2 } from "@/components/icons";
import { Button, Card, ErrorState, Skeleton } from "@/design-system";
import { ActionBar, DriverPage, ScreenHeader } from "@/features/driver/components/frame";
import { DocumentStatusBadge, DocumentThumbnail, VerificationBanner, documentLine } from "@/features/driver/components/kyc-bits";
import { describeDriverFailure } from "@/features/driver/errors";
import { documentFileHref, documentLabel, type KycDocument } from "@/features/driver/kyc/contract";
import { useCourierFile } from "@/features/driver/kyc/hooks";

// « Mes documents », after its mock-up: where the file stands, then each
// document with its picture, its status and its file. This screen is open to
// a courier who cannot work yet: it is where the file gets completed.

export function DocumentsContent() {
  const t = useTranslations("driver");
  const { data, isLoading, isError, error, refetch, isFetching } = useCourierFile();
  const back = { label: t("documents.back"), href: "/driver/profile" };

  return (
    <DriverPage>
      <ScreenHeader title={t("documents.title")} back={back} />

      {isLoading ? (
        <>
          <Skeleton className="h-20 rounded-panel" />
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-28 rounded-panel" />
          ))}
        </>
      ) : isError || !data ? (
        <Card flush>
          <ErrorState title={t("documents.loadError")} description={describeDriverFailure(error, t).message} onRetry={() => refetch()} retrying={isFetching} />
        </Card>
      ) : (
        <>
          <VerificationBanner verification={data.verification} onRefresh={() => refetch()} refreshing={isFetching} />

          <ul className="flex flex-col gap-3" aria-label={t("documents.list")}>
            {data.documents.map((document) => (
              <DocumentRow key={document.type} document={document} />
            ))}
          </ul>

          <p className="text-center text-meta text-foreground-muted md:text-left">{t("documents.formats")}</p>
          <ActionBar>
            <Button asChild variant="primary" icon={FilePlus2} className="h-touch w-full md:w-auto">
              <Link href="/driver/documents/new">{t("documents.add")}</Link>
            </Button>
          </ActionBar>
        </>
      )}
    </DriverPage>
  );
}

function DocumentRow({ document }: { document: KycDocument }) {
  const t = useTranslations("driver");
  const locale = useLocale();
  const { title, hint } = documentLabel(document.type, t);
  const sent = document.status !== "not_uploaded";
  // A record can outlive its file (a storage that was replaced): said, and no link that cannot work.
  const lost = sent && document.hasFile && !document.fileAvailable;

  return (
    <li>
      <Card data-document={document.type} className="flex gap-3">
        <DocumentThumbnail document={document} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="min-w-0">
            <h2 className="text-body font-semibold text-foreground">{title}</h2>
            <p className="text-label font-normal text-foreground-muted">{hint}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <DocumentStatusBadge status={document.status} />
            <span className="text-label font-normal text-foreground-muted tabular-nums">{documentLine(document, t, locale)}</span>
          </div>
          {document.status === "rejected" && <p className="text-label font-normal text-danger-fg">{document.rejectionReason ? t("documents.rejectedWithReason", { reason: document.rejectionReason }) : t("documents.rejected")}</p>}
          {lost && <p className="text-label font-normal text-warning-fg">{t("documents.lost")}</p>}

          <div className="mt-1 flex flex-wrap gap-2">
            {sent && document.id && document.fileAvailable && (
              <Button asChild size="compact" variant="outline">
                <a href={documentFileHref(document.id)} target="_blank" rel="noreferrer" aria-label={t("documents.viewFileOf", { title })}>
                  {t("documents.viewFile")}
                </a>
              </Button>
            )}
            <Button asChild size="compact">
              <Link href={`/driver/documents/new?type=${document.type}`} aria-label={sent ? t("documents.replaceOf", { title }) : t("documents.sendOf", { title })}>
                {sent ? t("documents.replace") : t("documents.send")}
              </Link>
            </Button>
          </div>
        </div>
      </Card>
    </li>
  );
}
