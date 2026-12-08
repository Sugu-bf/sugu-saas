"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTimeZone, useTranslations } from "next-intl";
import { toast } from "sonner";
import { FormField, Select } from "@/design-system";
import { DEFAULT_TIME_ZONE, LOCALE_META, LOCALES, type Locale } from "@/i18n/locales";
import { splitCurrencies } from "@/i18n/currency";
import { useDisplayCurrency } from "@/i18n/currency-provider";
import { SettingsGroup, SettingsPanel } from "./parts";

// ============================================================
// "Langue, devise et fuseau horaire": three separate choices,
// each saved on its own (PATCH /api/auth/preferences). Changing
// the language shows neither euros nor another hour. The currency
// list comes from GET /api/currencies (African currencies first);
// another currency than FCFA only adds an indicative equivalent.
// ============================================================

/** Key of the section added by `SettingsFrame` to every profile. */
export const PREFERENCES_SECTION = "preferences";

export const PREFERENCE_TIME_ZONES = [
  "Africa/Ouagadougou",
  "Africa/Abidjan",
  "Africa/Bamako",
  "Africa/Dakar",
  "Africa/Niamey",
  "Africa/Lome",
  "Africa/Porto-Novo",
  "Africa/Accra",
  "Africa/Lagos",
  "Europe/Paris",
] as const;

type PreferenceField = "locale" | "currency" | "timezone";

export function PreferencesPanel() {
  const t = useTranslations("settings.preferences");
  const tc = useTranslations("currency");
  const locale = useLocale() as Locale;
  const timeZone = useTimeZone() ?? DEFAULT_TIME_ZONE;
  const router = useRouter();
  // Read from the sugu_currency cookie by the server too: no hydration gap.
  const display = useDisplayCurrency();
  const { ensureCurrencies } = display;
  useEffect(() => {
    void ensureCurrencies();
  }, [ensureCurrencies]);
  const [chosen, setChosen] = useState<Partial<Record<PreferenceField, string>>>({});
  const values: Record<PreferenceField, string> = {
    locale: chosen.locale ?? locale,
    currency: chosen.currency ?? display.currency,
    timezone: chosen.timezone ?? timeZone,
  };
  const [saving, setSaving] = useState<PreferenceField | null>(null);
  const [, startTransition] = useTransition();

  const save = async (field: PreferenceField, value: string) => {
    const previous = values[field];
    if (value === previous) return;
    setChosen((current) => ({ ...current, [field]: value }));
    setSaving(field);
    try {
      const response = await fetch("/api/auth/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: value }),
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error(String(response.status));
      if (field === "currency") display.setCurrency(value);
      toast.success(t("saved"));
      // Server components render again with the new language, currency or time zone.
      startTransition(() => router.refresh());
    } catch {
      setChosen((current) => ({ ...current, [field]: previous }));
      toast.error(t("failed"));
    } finally {
      setSaving(null);
    }
  };

  const { african, international } = splitCurrencies(display.currencies);
  const currencyOption = (code: string, name: string) => (
    <option key={code} value={code}>
      {tc("option", { name, code })}
    </option>
  );
  // Until the list arrives, the current choice stays selectable.
  const currencyListed = display.currencies.some((entry) => entry.code === values.currency);

  const timeZones: readonly string[] = PREFERENCE_TIME_ZONES.includes(values.timezone as (typeof PREFERENCE_TIME_ZONES)[number])
    ? PREFERENCE_TIME_ZONES
    : [values.timezone, ...PREFERENCE_TIME_ZONES];

  return (
    <SettingsPanel primary title={t("title")} description={t("description")}>
      <SettingsGroup title={t("groupTitle")} description={t("independent")}>
        <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-3">
          <FormField label={t("language")} hint={t("languageHint")}>
            <Select
              value={values.locale}
              disabled={saving !== null}
              onChange={(event) => void save("locale", event.target.value)}
              options={LOCALES.map((code) => ({ value: code, label: LOCALE_META[code].label }))}
              data-testid="preferences-locale"
            />
          </FormField>
          <FormField label={t("currency")} hint={t("currencyHint")}>
            <Select
              value={values.currency}
              disabled={saving !== null}
              onChange={(event) => void save("currency", event.target.value)}
              data-testid="preferences-currency"
            >
              {!currencyListed && currencyOption(values.currency, values.currency === "XOF" ? tc("baseName") : values.currency)}
              {african.length > 0 && (
                <optgroup label={tc("groups.africa")}>{african.map((entry) => currencyOption(entry.code, entry.name))}</optgroup>
              )}
              {international.length > 0 && (
                <optgroup label={tc("groups.international")}>
                  {international.map((entry) => currencyOption(entry.code, entry.name))}
                </optgroup>
              )}
            </Select>
          </FormField>
          <FormField label={t("timezone")} hint={t("timezoneHint")}>
            <Select
              value={values.timezone}
              disabled={saving !== null}
              onChange={(event) => void save("timezone", event.target.value)}
              options={timeZones.map((zone) => ({ value: zone, label: zone.replace(/_/g, " ") }))}
              data-testid="preferences-timezone"
            />
          </FormField>
        </div>
      </SettingsGroup>
    </SettingsPanel>
  );
}
