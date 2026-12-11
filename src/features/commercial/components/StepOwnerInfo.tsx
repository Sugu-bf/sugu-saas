import { useTranslations } from "next-intl";
import { User, Mail, Phone } from "@/components/icons";
import { Field, PillInput } from "@/components/shared/settings-ui";
import type { CommercialFormData } from "../types/commercial.types";

interface StepOwnerInfoProps {
  data: CommercialFormData;
  onChange: (field: keyof CommercialFormData, value: string | number | File | number[] | string[] | null) => void;
  errors: Record<string, string>;
}

export default function StepOwnerInfo({ data, onChange, errors }: StepOwnerInfoProps) {
  const t = useTranslations("commercial.owner");
  return (
    <div className="space-y-4 animate-fade-in">
      <div className="text-center mb-6">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t("title")}</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("subtitle")}</p>
      </div>

      <Field label={t("nameLabel")} required hint={t("nameHint")}>
        <PillInput
          value={data.owner_name}
          onChange={(v) => onChange("owner_name", v)}
          placeholder={t("namePlaceholder")}
          prefix={<User className="h-4 w-4" />}
          className={errors.owner_name ? "border-red-300 focus:border-red-500" : ""}
        />
        {errors.owner_name && (
          <p className="mt-1 text-xs text-red-500">{errors.owner_name}</p>
        )}
      </Field>

      <Field label={t("emailLabel")} required hint={t("emailHint")}>
        <PillInput
          value={data.owner_email}
          onChange={(v) => onChange("owner_email", v)}
          type="email"
          placeholder={t("emailPlaceholder")}
          prefix={<Mail className="h-4 w-4" />}
          className={errors.owner_email ? "border-red-300 focus:border-red-500" : ""}
        />
        {errors.owner_email && (
          <p className="mt-1 text-xs text-red-500">{errors.owner_email}</p>
        )}
      </Field>

      <Field label={t("phoneLabel")} required hint={t("phoneHint")}>
        <PillInput
          value={data.owner_phone}
          onChange={(v) => onChange("owner_phone", v)}
          placeholder={t("phonePlaceholder")}
          prefix={<Phone className="h-4 w-4" />}
          className={errors.owner_phone ? "border-red-300 focus:border-red-500" : ""}
        />
        {errors.owner_phone && (
          <p className="mt-1 text-xs text-red-500">{errors.owner_phone}</p>
        )}
      </Field>
    </div>
  );
}
