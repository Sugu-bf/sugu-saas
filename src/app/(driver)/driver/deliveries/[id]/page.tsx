import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MissionDetailContent } from "./mission-detail-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("meta.mission.title"), description: t("meta.mission.description") };
}

export default async function DriverMissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MissionDetailContent id={id} />;
}
