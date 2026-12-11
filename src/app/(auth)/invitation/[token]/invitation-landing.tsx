"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { LogIn, MessageSquareQuote } from "@/components/icons";
import { Alert, Button, Skeleton } from "@/design-system";
import { useSession } from "@/features/auth";
import { AuthCard } from "@/features/auth/components/auth-frame";
import { formatDate } from "@/i18n/format";
import { LanabagaCard } from "@/features/lanaya/components/seller-screen";
import { describeLanayaFailure } from "@/features/lanaya/errors";
import { isInvitationToken, useInvitationPreview } from "@/features/lanaya/hooks";
import { canEnterSpace } from "@/lib/auth/session-user";
import { ApiError } from "@/lib/http/api-error";

/**
 * Where the link of an invitation lands. A signed-in seller answers from
 * their own space; anyone else sees who invites them and is asked to sign
 * in first. Nothing is recorded on this page.
 */
export function InvitationLanding({ token: raw }: { token: string }) {
  const t = useTranslations("auth.invitation");
  const locale = useLocale();
  const router = useRouter();
  const token = isInvitationToken(raw) ? raw : null;
  const { data: user, isLoading } = useSession();
  const answerPath = token ? `/vendor/lanaya?invitation=${encodeURIComponent(token)}` : "/vendor/lanaya";
  const isSeller = !!user && canEnterSpace(user, "vendor");
  const preview = useInvitationPreview(isLoading || isSeller ? null : token);

  useEffect(() => {
    if (isSeller && token) router.replace(answerPath);
  }, [isSeller, token, answerPath, router]);

  if (!token || preview.isError) {
    const gone = !token || (preview.error instanceof ApiError && preview.error.status === 404);
    return (
      <AuthCard title={gone ? t("notFoundTitle") : t("unavailableTitle")}>
        <Alert tone="info" title={gone ? t("goneAlert") : t("failedAlert")}>
          {gone ? t("goneText") : describeLanayaFailure(preview.error).message}
        </Alert>
      </AuthCard>
    );
  }

  if (isLoading || isSeller || !preview.data) {
    return (
      <AuthCard title={t("title")}>
        <p role="status" className="sr-only">
          {t("opening")}
        </p>
        <Skeleton className="h-40 rounded-control" />
      </AuthCard>
    );
  }

  const data = preview.data;
  const name = data.lanabaga.name ?? t("someone");
  const loginHref = `/login?redirect=${encodeURIComponent(answerPath)}`;

  return (
    <AuthCard wide title={t("title")} description={t("invites", { name, company: data.company_name })}>
      <div className="flex flex-col gap-4">
        <LanabagaCard card={data.lanabaga} />
        {data.message && (
          <blockquote className="flex gap-2 rounded-control border border-border bg-surface-subtle p-3 text-label font-normal text-foreground">
            <MessageSquareQuote className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
            <span className="min-w-0 break-words">{data.message}</span>
          </blockquote>
        )}
        <p className="text-body text-foreground-muted">
          {t("disclaimer", { date: formatDate(data.expires_at, { locale }) || "—" })}
        </p>
        {user ? (
          <Alert tone="info" title={t("wrongAccountTitle")}>
            {t("wrongAccountText")}
          </Alert>
        ) : (
          <Button asChild variant="primary" icon={LogIn} className="h-touch w-full">
            <Link href={loginHref}>{t("signInToAnswer")}</Link>
          </Button>
        )}
        <p className="text-label font-normal text-foreground-muted">
          {t("noAccount")}
        </p>
      </div>
    </AuthCard>
  );
}
