import { useTranslations } from "next-intl";
import { User, Phone } from "@/components/icons";
import { Field, PillInput } from "@/components/shared/settings-ui";
import type { CommercialFormData } from "../types/commercial.types";

interface StepAgentInfoProps {
  data: CommercialFormData;
  onChange: (field: keyof CommercialFormData, value: string | number | File | number[] | string[] | null) => void;
  errors: Record<string, string>;
}

export default function StepAgentInfo({ data, onChange, errors }: StepAgentInfoProps) {
  const t = useTranslations("commercial.agent");
  return (
    <div className="space-y-4 animate-fade-in">
      <div className="text-center mb-6">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t("title")}</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("subtitle")}</p>
      </div>

      <Field label={t("nameLabel")} required hint={t("nameHint")}>
        <PillInput
          value={data.agent_name}
          onChange={(v) => onChange("agent_name", v)}
          placeholder={t("namePlaceholder")}
          prefix={<User className="h-4 w-4" />}
          className={errors.agent_name ? "border-red-300 focus:border-red-500" : ""}
        />
        {errors.agent_name && (
          <p className="mt-1 text-xs text-red-500">{errors.agent_name}</p>
        )}
      </Field>

      <Field label={t("phoneLabel")} required hint={t("phoneHint")}>
        <PillInput
          value={data.agent_phone}
          onChange={(v) => onChange("agent_phone", v)}
          placeholder={t("phonePlaceholder")}
          prefix={<Phone className="h-4 w-4" />}
          className={errors.agent_phone ? "border-red-300 focus:border-red-500" : ""}
        />
        {errors.agent_phone && (
          <p className="mt-1 text-xs text-red-500">{errors.agent_phone}</p>
        )}
      </Field>
    </div>
  );
}
