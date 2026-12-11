"use client";

import { useTranslations } from "next-intl";
import { Bell, CreditCard, Crown, Palette, Puzzle, Scale, Shield, Trash2, Truck, User, Users } from "@/components/icons";
import { Card, ErrorState, Skeleton } from "@/design-system";
import { SettingsFrame, describeSettingsLoadFailure, type SettingsSection } from "@/features/settings";
import { GroupBuyingSection } from "./group-buying-section";
import { useVendorSettingsModel } from "./hooks";
import { PaymentsSection } from "./payments-section";
import { ProfileSection } from "./profile-section";
import { CloseVendorAccount, DeliverySection, DisplaySection, IntegrationsSection, LegalSection, NotificationsSection, SecuritySettings, SubscriptionSection } from "./sections";

// `/vendor/settings`: the eleven sections of the seller's settings (V9, and group buying).

type VendorSection = "profile" | "payments" | "delivery" | "group-buying" | "notifications" | "security" | "integrations" | "display" | "subscription" | "legal" | "delete";

/** The sections, in order; their label is the translation of `vendor.settings.sections.<key>`. */
export const VENDOR_SECTIONS: Omit<SettingsSection<VendorSection>, "label">[] = [
  { key: "profile", icon: User },
  { key: "payments", icon: CreditCard },
  { key: "delivery", icon: Truck },
  { key: "group-buying", icon: Users },
  { key: "notifications", icon: Bell },
  { key: "security", icon: Shield },
  { key: "integrations", icon: Puzzle },
  { key: "display", icon: Palette },
  { key: "subscription", icon: Crown },
  { key: "legal", icon: Scale },
  { key: "delete", icon: Trash2, danger: true },
];

export function VendorSettingsScreen() {
  const t = useTranslations("vendor.settings");
  const settings = useVendorSettingsModel();
  const sections: SettingsSection<VendorSection>[] = VENDOR_SECTIONS.map((section) => ({ ...section, label: t(`sections.${section.key}`) }));

  return (
    <SettingsFrame
      description={t("description")}
      sections={sections}
      render={(key) => {
        // The sections that only read other sources do not wait for the settings.
        if (key === "payments") return <PaymentsSection />;
        if (key === "group-buying") return <GroupBuyingSection />;
        if (key === "integrations") return <IntegrationsSection />;
        if (key === "subscription") return <SubscriptionSection />;
        if (key === "delete") return <CloseVendorAccount />;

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
          case "profile":
            return <ProfileSection model={model} />;
          case "delivery":
            return <DeliverySection model={model} />;
          case "notifications":
            return <NotificationsSection model={model} />;
          case "security":
            return <SecuritySettings model={model} />;
          case "display":
            return <DisplaySection model={model} />;
          case "legal":
            return <LegalSection model={model} />;
        }
      }}
    />
  );
}

export function SettingsLoading() {
  const t = useTranslations("vendor.settings");
  return (
    <div className="flex flex-col gap-4" aria-busy>
      <span className="sr-only" role="status">
        {t("loading")}
      </span>
      <Skeleton className="h-16 w-full rounded-panel" />
      <Skeleton className="h-80 w-full rounded-panel" />
    </div>
  );
}
