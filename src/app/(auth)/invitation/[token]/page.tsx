import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InvitationLanding } from "./invitation-landing";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.invitation");
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    // The link is a secret given to one person: never indexed.
    robots: { index: false, follow: false },
  };
}

interface Props {
  params: Promise<{ token: string }>;
}

export default async function InvitationPage({ params }: Props) {
  const { token } = await params;
  return <InvitationLanding token={token} />;
}
