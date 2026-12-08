import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DriverSignupWizard } from "./_components/driver-signup-wizard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.driver");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default function DriverSignupPage() {
  return (
    <Suspense fallback={null}>
      <DriverSignupWizard />
    </Suspense>
  );
}
