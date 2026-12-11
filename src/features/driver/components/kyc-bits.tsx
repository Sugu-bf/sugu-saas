"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CircleCheck, Clock, FileText, FileWarning, RefreshCw, XCircle } from "@/components/icons";
import { Alert, Badge, Button, cn, type Tone } from "@/design-system";
import { useSession } from "@/features/auth";
import { formatDay } from "../format";
import type { DriverT } from "../i18n";
import { documentFileHref, documentLabel, verificationMessage, type DocumentStatus, type KycDocument, type Verification } from "../kyc/contract";

// The pieces of the file of a courier: where the verification stands, the
// status of a document, the picture of a document. A document is read
// through the portal, behind the session, and only by its courier.

const STATUS: Record<DocumentStatus, { tone: Tone; icon: typeof Clock }> = {
  verified: { tone: "success", icon: CircleCheck },
  pending: { tone: "warning", icon: Clock },
  rejected: { tone: "danger", icon: XCircle },
  not_uploaded: { tone: "neutral", icon: FileWarning },
};

export function DocumentStatusBadge({ status, className }: { status: DocumentStatus; className?: string }) {
  const t = useTranslations("driver");
  const { tone, icon } = STATUS[status];
  return (
    <Badge tone={tone} icon={icon} data-document-status={status} className={className}>
      {t(`kyc.documentStatus.${status}`)}
    </Badge>
  );
}

/** Where the file stands, in the badge of the profile. */
const STATE_BADGE = {
  approved: "success",
  pending: "info",
  incomplete: "warning",
  rejected: "danger",
  paused: "neutral",
  suspended: "danger",
} as const satisfies Record<string, Tone>;
type BadgeState = keyof typeof STATE_BADGE;

export function VerificationBadge({ verification }: { verification: Verification }) {
  const t = useTranslations("driver");
  const known = verification.state in STATE_BADGE ? (verification.state as BadgeState) : null;
  return (
    <Badge tone={known ? STATE_BADGE[known] : "neutral"} data-verification={verification.state}>
      {known ? t(`kyc.state.${known}`) : t("kyc.state.unknown")}
    </Badge>
  );
}

/**
 * What the courier is told about their file, and — while they cannot work —
 * a way to ask the server again once the agency has decided.
 */
export function VerificationBanner({ verification, onRefresh, refreshing }: { verification: Verification; onRefresh?: () => void; refreshing?: boolean }) {
  const t = useTranslations("driver");
  const { tone, title, body } = verificationMessage(verification, t);
  const { refetch, isFetching } = useSession();
  const waiting = !verification.canDeliver;

  return (
    <Alert
      tone={tone === "neutral" ? "info" : tone}
      title={title}
      actionsPlacement="end"
      actions={
        waiting && (
          <Button
            size="compact"
            icon={RefreshCw}
            loading={refreshing || isFetching}
            onClick={() => {
              // The file, and the session with it: an approval opens the missions.
              onRefresh?.();
              void refetch();
            }}
          >
            {t("kyc.checkStatus")}
          </Button>
        )
      }
    >
      {body}
      {verification.missing.length > 0 && (
        <span className="mt-1 block">
          {t("kyc.missing", { count: verification.missing.length, documents: verification.missing.map((type) => documentLabel(type, t).title).join(", ") })}
        </span>
      )}
    </Alert>
  );
}

/**
 * The picture of a document: itself when it is an image, a sheet otherwise
 * (a PDF, or a file that is no longer on the server). An image that cannot
 * be read falls back to the sheet instead of a broken picture.
 */
export function DocumentThumbnail({ document, className }: { document: KycDocument; className?: string }) {
  const source = document.id !== null && document.isImage && document.fileAvailable ? `${documentFileHref(document.id)}?v=${encodeURIComponent(document.uploadedAt ?? "")}` : null;
  // Remembered per file: a document sent again is tried again.
  const [broken, setBroken] = useState<string | null>(null);
  const showImage = source !== null && broken !== source;

  return (
    <span className={cn("flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-control border border-border bg-surface-subtle", className)}>
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- a private document relayed with the session: nothing for the image optimiser, which would cache it.
        <img src={source} alt="" loading="lazy" decoding="async" onError={() => setBroken(source)} className="size-full object-cover" />
      ) : (
        <FileText className="size-6 text-foreground-subtle" aria-hidden="true" />
      )}
    </span>
  );
}

/** « Envoyé le 12 oct. » under a document, or what is expected when nothing was sent. */
export function documentLine(document: KycDocument, t: DriverT, locale: string): string {
  if (document.status === "not_uploaded") return document.required ? t("kyc.line.required") : t("kyc.line.optional");
  return document.uploadedAt ? t("kyc.line.sentOn", { date: formatDay(document.uploadedAt, locale) }) : t("kyc.line.sent");
}
