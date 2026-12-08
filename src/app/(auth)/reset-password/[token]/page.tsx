import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/features/auth/components/auth-frame";
import { SetPasswordForm } from "@/features/auth/set-password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.setPassword");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

interface Props {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ email?: string }>;
}

export default async function SetPasswordPage({ params, searchParams }: Props) {
  const { token } = await params;
  const { email } = await searchParams;
  const t = await getTranslations("auth.setPassword");

  return (
    <AuthCard title={t("title")} description={t("description")}>
      <SetPasswordForm token={token} email={typeof email === "string" ? email : ""} />
    </AuthCard>
  );
}
