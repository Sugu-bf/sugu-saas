import { useTranslations } from "next-intl";
import { Skeleton } from "@/design-system";
import { DriverPage } from "@/features/driver/components/frame";

export default function MissionsLoading() {
  const t = useTranslations("driver");
  return (
    <DriverPage aria-busy>
      <p role="status" className="sr-only">
        {t("loading.missions")}
      </p>
      <Skeleton className="h-11 w-48" />
      <Skeleton className="h-10 rounded-panel" />
      <Skeleton className="h-10 rounded-panel" />
      {Array.from({ length: 3 }, (_, index) => (
        <Skeleton key={index} className="h-56 rounded-panel" />
      ))}
    </DriverPage>
  );
}
