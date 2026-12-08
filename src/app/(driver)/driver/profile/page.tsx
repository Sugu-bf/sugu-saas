import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProfileContent } from "./profile-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("meta.profile.title"), description: t("meta.profile.description") };
}

export default function DriverProfilePage() {
  return <ProfileContent />;
}
