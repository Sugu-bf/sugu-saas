import { useState } from "react";
import { useTranslations } from "next-intl";
import { MapPin, Navigation, Compass } from "@/components/icons";
import { Field, PillInput, PillSelect, PillButton } from "@/components/shared/settings-ui";
import type { CommercialFormData, CommercialCountry } from "../types/commercial.types";

interface StepLocationProps {
  data: CommercialFormData;
  onChange: (field: keyof CommercialFormData, value: string | number | File | number[] | string[] | null) => void;
  countries: CommercialCountry[];
  errors: Record<string, string>;
}

export default function StepLocation({ data, onChange, countries, errors }: StepLocationProps) {
  const [geoLoading, setGeoLoading] = useState(false);
  const t = useTranslations("commercial.location");
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [geoOk, setGeoOk] = useState(false);

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      setGeoOk(false);
      setGeoMessage(t("geoUnsupported"));
      return;
    }

    setGeoLoading(true);
    setGeoMessage(null);
    setGeoOk(false);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        onChange("lat", position.coords.latitude);
        onChange("lng", position.coords.longitude);
        setGeoLoading(false);
        setGeoOk(true);
        setGeoMessage(t("geoSuccess"));
      },
      (error) => {
        setGeoLoading(false);
        switch (error.code) {
          case error.PERMISSION_DENIED:
            setGeoMessage(t("geoDenied"));
            break;
          case error.POSITION_UNAVAILABLE:
            setGeoMessage(t("geoUnavailable"));
            break;
          case error.TIMEOUT:
            setGeoMessage(t("geoTimeout"));
            break;
          default:
            setGeoMessage(t("geoError"));
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const countryOptions = countries.map((c) => ({
    value: c.code,
    label: `${c.name} (${c.code})`
  }));

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="text-center mb-6">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{t("title")}</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("subtitle")}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label={t("countryLabel")} required>
          <PillSelect
            value={data.country}
            onChange={(v) => onChange("country", v)}
            options={countryOptions.length > 0 ? countryOptions : [{ value: "BF", label: "Burkina Faso (BF)" }]}
          />
        </Field>

        <Field label={t("cityLabel")} required>
          <PillInput
            value={data.city}
            onChange={(v) => onChange("city", v)}
            placeholder={t("cityPlaceholder")}
            prefix={<MapPin className="h-4 w-4" />}
            className={errors.city ? "border-red-300 focus:border-red-500" : ""}
          />
          {errors.city && (
            <p className="mt-1 text-xs text-red-500">{errors.city}</p>
          )}
        </Field>
      </div>

      <Field label={t("neighborhoodLabel")} hint={t("neighborhoodHint")}>
        <PillInput
          value={data.neighborhood}
          onChange={(v) => onChange("neighborhood", v)}
          placeholder={t("neighborhoodPlaceholder")}
          prefix={<Compass className="h-4 w-4" />}
        />
      </Field>

      <Field label={t("addressLabel")} required hint={t("addressHint")}>
        <PillInput
          value={data.address}
          onChange={(v) => onChange("address", v)}
          placeholder={t("addressPlaceholder")}
          prefix={<MapPin className="h-4 w-4" />}
          className={errors.address ? "border-red-300 focus:border-red-500" : ""}
        />
        {errors.address && (
          <p className="mt-1 text-xs text-red-500">{errors.address}</p>
        )}
      </Field>

      <div className="border border-white/60 dark:border-gray-800/40 bg-white/30 dark:bg-white/5 rounded-2xl p-4 mt-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
              <Navigation className="h-4 w-4 text-sugu-500" />
              {t("gpsTitle")}
            </h3>
            <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">
              {data.lat && data.lng 
                ? t("gpsCoordinates", { lat: data.lat.toFixed(5), lng: data.lng.toFixed(5) }) 
                : t("gpsNotCaptured")
              }
            </p>
          </div>
          
          <PillButton
            type="button"
            variant="outline"
            size="sm"
            onClick={handleGetLocation}
            disabled={geoLoading}
            className="w-full sm:w-auto"
          >
            {geoLoading ? t("gpsCapturing") : t("gpsButton")}
          </PillButton>
        </div>
        
        {geoMessage && (
          <p className={`mt-2 text-xs font-medium ${geoOk ? "text-green-500" : "text-amber-500"}`}>
            {geoMessage}
          </p>
        )}
      </div>
    </div>
  );
}
