import { useTranslations } from "next-intl";
import { Skeleton } from "@/design-system";
import { DriverPage, KpiGrid } from "@/features/driver/components/frame";

export default function DriverDashboardLoading() {
  const t = useTranslations("driver");
  return (
    <DriverPage wide aria-busy>
      <p role="status" className="sr-only">
        {t("loading.dashboard")}
      </p>
      <div className="flex items-center gap-3">
        <Skeleton className="size-12 rounded-pill" />
        <Skeleton className="h-7 w-44" />
      </div>
      <KpiGrid label={t("loading.figures")}>
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-16 rounded-panel" />
        ))}
      </KpiGrid>
      <Skeleton className="h-56 rounded-panel lg:max-w-2xl" />
    </DriverPage>
  );
}
