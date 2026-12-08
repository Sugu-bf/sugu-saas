import { useTranslations } from "next-intl";
import { Skeleton } from "@/design-system";
import { AgencyPage } from "@/features/agency/components/page";

export default function CodRemittancesLoading() {
  const t = useTranslations("agency.cod");
  return (
    <AgencyPage aria-busy>
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Skeleton className="h-9 w-48" />
      <div className="grid gap-3 md:grid-cols-3">
        <Skeleton className="h-28 rounded-panel" />
      </div>
      <Skeleton className="h-16 rounded-panel" />
      <Skeleton className="h-96 rounded-panel" />
    </AgencyPage>
  );
}
