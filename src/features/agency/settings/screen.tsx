"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Bell, Building2, Car, CreditCard, Crown, MapPinned, ShieldCheck, User } from "@/components/icons";
import { Card, ErrorState } from "@/design-system";
import { useSession } from "@/features/auth/hooks";
import { SettingsFrame, describeSettingsLoadFailure, type SettingsSection } from "@/features/settings";
import { SettingsLoading } from "@/features/vendor/settings/screen";
import { fetchAgencySettings } from "./api";
import {
  AgencyAccountSection,
  AgencyIdentitySection,
  AgencyNotificationsSection,
  AgencyPaymentsSection,
  AgencySecuritySection,
  AgencySubscriptionSection,
  FleetSection,
  agencySettingsKey,
} from "./sections";
import { ZonesSection } from "./zones-section";

// `/agency/settings`: the eight sections of an agency's settings (V9).

type AgencySection = "agency" | "account" | "vehicles" | "zones" | "payments" | "notifications" | "security" | "subscription";

/** The sections, in order; `label` is a key of `agency.settings.sections`, translated when drawn. */
export const AGENCY_SECTIONS: SettingsSection<AgencySection>[] = [
  { key: "agency", label: "agency", icon: Building2 },
  { key: "account", label: "account", icon: User },
  { key: "vehicles", label: "vehicles", icon: Car },
  { key: "zones", label: "zones", icon: MapPinned },
  { key: "payments", label: "payments", icon: CreditCard },
  { key: "notifications", label: "notifications", icon: Bell },
  { key: "security", label: "security", icon: ShieldCheck },
  { key: "subscription", label: "subscription", icon: Crown },
];

export function AgencySettingsScreen() {
  const t = useTranslations("agency.settings");
  const sections = AGENCY_SECTIONS.map((section) => ({ ...section, label: t(`sections.${section.key}`) }));
  const pathname = usePathname();
  const session = useSession();
  const agencyId = session.data?.delivery_partner_id ?? null;
  const settings = useQuery({
    queryKey: agencySettingsKey(agencyId ?? "none"),
    queryFn: () => fetchAgencySettings(agencyId!),
    enabled: agencyId !== null,
    staleTime: 30_000,
  });

  return (
    <SettingsFrame
      description={t("description")}
      sections={sections}
      render={(key) => {
        if (key === "notifications") return <AgencyNotificationsSection />;
        if (key === "security") return <AgencySecuritySection />;
        if (key === "subscription") return <AgencySubscriptionSection />;
        if (key === "payments") return <AgencyPaymentsSection />;

        if (!agencyId) {
          if (session.isPending) return <SettingsLoading />;
          return (
            <Card>
              <ErrorState title={t("noAgency.title")} description={t("noAgency.description")} />
            </Card>
          );
        }
        if (key === "zones") return <ZonesSection agencyId={agencyId} />;

        if (settings.isPending) return <SettingsLoading />;
        if (settings.isError) {
          return (
            <Card>
              <ErrorState title={t("unavailable")} description={describeSettingsLoadFailure(settings.error)} onRetry={() => settings.refetch()} retrying={settings.isFetching} />
            </Card>
          );
        }
        const model = settings.data;
        switch (key) {
          case "agency":
            return <AgencyIdentitySection agencyId={agencyId} model={model} onOpenZones={`${pathname}?section=zones`} />;
          case "account":
            return <AgencyAccountSection model={model} />;
          case "vehicles":
            return <FleetSection model={model} />;
        }
      }}
    />
  );
}
