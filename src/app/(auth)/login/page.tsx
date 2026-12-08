import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/features/auth/components/auth-frame";
import { LoginForm } from "@/features/auth/login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.login");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reason?: string | string[] }> }) {
  const { reason } = await searchParams;
  const t = await getTranslations("auth.login");
  return (
    <AuthCard title={t("title")} description={t("description")}>
      <LoginForm initialReason={Array.isArray(reason) ? reason[0] : reason} />
    </AuthCard>
  );
}
