import type { Metadata } from "next";
import { AuthCard } from "@/features/auth/components/auth-frame";
import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = {
  title: "Connexion",
  description: "Connectez-vous à votre espace Feredia.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reason?: string | string[] }> }) {
  const { reason } = await searchParams;
  return (
    <AuthCard title="Connexion" description="Accédez à votre espace vendeur, agence ou coursier.">
      <LoginForm initialReason={Array.isArray(reason) ? reason[0] : reason} />
    </AuthCard>
  );
}
