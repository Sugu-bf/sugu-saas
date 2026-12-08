import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MissionStepsContent } from "./mission-steps-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("meta.missionSteps.title"), description: t("meta.missionSteps.description") };
}

export default async function DriverMissionStepsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MissionStepsContent id={id} />;
}
