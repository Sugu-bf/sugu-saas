import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InvitationsContent } from "./invitations-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lanaya");
  return { title: t("meta.invitations.title"), description: t("meta.invitations.description") };
}

export default function LanabagaInvitationsPage() {
  return <InvitationsContent />;
}
