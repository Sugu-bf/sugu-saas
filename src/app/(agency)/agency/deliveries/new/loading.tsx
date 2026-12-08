import { useTranslations } from "next-intl";
import { Skeleton } from "@/design-system";
import { AgencyPage } from "@/features/agency/components/page";

export default function CreateDeliveryLoading() {
  const t = useTranslations("agency.deliveries.loading");
  return (
    <AgencyPage className="max-w-3xl" aria-busy>
      <p role="status" className="sr-only">
        {t("form")}
      </p>
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-96 rounded-panel" />
    </AgencyPage>
  );
}
