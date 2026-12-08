import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LanabagaSignup } from "./lanabaga-signup";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.lanabaga");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default function LanabagaSignupPage() {
  return <LanabagaSignup />;
}
