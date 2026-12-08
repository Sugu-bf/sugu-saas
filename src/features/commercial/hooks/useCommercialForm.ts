import { useState } from "react";
import { useTranslations } from "next-intl";
import { commercialApi } from "../api/commercial.api";
import type { CommercialFormData } from "../types/commercial.types";
import { ApiError } from "@/lib/http/api-error";

const DEFAULT_FORM_DATA: CommercialFormData = {
  agent_name: "",
  agent_phone: "",
  store_name: "",
  description: "",
  category_ids: [],
  owner_name: "",
  owner_email: "",
  owner_phone: "",
  country: "BF",
  city: "",
  address: "",
  neighborhood: "",
  lat: null,
  lng: null,
  logo: null,
  cover: null,
  payment_provider: "",
  payment_phone: "",
  payment_account_name: "",
  security_code: "",
};

/** Codes d'erreur métier traduits côté front (commercial.errors.<code>). */
const KNOWN_ERROR_CODES = [
  "COMMERCIAL_FORM_DISABLED",
  "INVALID_SECURITY_CODE",
  "COMMERCIAL_RATE_LIMIT_IP",
  "COMMERCIAL_RATE_LIMIT_DAILY",
  "COMMERCIAL_DUPLICATE_EMAIL",
  "STORE_DUPLICATE_SLUG",
] as const;

type KnownErrorCode = (typeof KNOWN_ERROR_CODES)[number];

function isKnownErrorCode(code: string): code is KnownErrorCode {
  return (KNOWN_ERROR_CODES as readonly string[]).includes(code);
}

export function useCommercialForm() {
  const t = useTranslations("commercial");
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState<CommercialFormData>(DEFAULT_FORM_DATA);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const setField = (key: keyof CommercialFormData, value: string | number | File | number[] | string[] | null) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  const validateStep = (step: number): boolean => {
    const newErrors: Record<string, string> = {};

    if (step === 1) {
      if (!formData.agent_name.trim()) {
        newErrors.agent_name = t("validation.agentNameRequired");
      } else if (formData.agent_name.trim().length < 2) {
        newErrors.agent_name = t("validation.nameMin");
      }
      
      const phoneRegex = /^\+?[0-9]{8,15}$/;
      if (!formData.agent_phone.trim()) {
        newErrors.agent_phone = t("validation.phoneRequired");
      } else if (!phoneRegex.test(formData.agent_phone.trim().replace(/\s/g, ""))) {
        newErrors.agent_phone = t("validation.phoneInvalid");
      }
    }

    if (step === 2) {
      if (!formData.store_name.trim()) {
        newErrors.store_name = t("validation.storeNameRequired");
      } else if (formData.store_name.trim().length < 2) {
        newErrors.store_name = t("validation.nameMin");
      }
      
      if (formData.category_ids.length === 0) {
        newErrors.category_ids = t("validation.categoryRequired");
      }
    }

    if (step === 3) {
      if (!formData.owner_name.trim()) {
        newErrors.owner_name = t("validation.ownerNameRequired");
      } else if (formData.owner_name.trim().length < 2) {
        newErrors.owner_name = t("validation.nameMin");
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!formData.owner_email.trim()) {
        newErrors.owner_email = t("validation.emailRequired");
      } else if (!emailRegex.test(formData.owner_email.trim())) {
        newErrors.owner_email = t("validation.emailInvalid");
      }

      const phoneRegex = /^\+?[0-9]{8,15}$/;
      if (!formData.owner_phone.trim()) {
        newErrors.owner_phone = t("validation.phoneRequired");
      } else if (!phoneRegex.test(formData.owner_phone.trim().replace(/\s/g, ""))) {
        newErrors.owner_phone = t("validation.phoneInvalid");
      }
    }

    if (step === 4) {
      if (!formData.city.trim()) {
        newErrors.city = t("validation.cityRequired");
      }
      if (!formData.address.trim()) {
        newErrors.address = t("validation.addressRequired");
      }
    }

    if (step === 5) {
      if (!formData.security_code.trim()) {
        newErrors.security_code = t("validation.securityCodeRequired");
      } else if (formData.security_code.trim().length < 10) {
        newErrors.security_code = t("validation.securityCodeMin");
      }

      if (formData.payment_provider) {
        const phoneRegex = /^\+?[0-9]{8,15}$/;
        if (formData.payment_provider !== "bank" && !formData.payment_phone.trim()) {
          newErrors.payment_phone = t("validation.paymentPhoneRequired");
        } else if (formData.payment_phone.trim() && !phoneRegex.test(formData.payment_phone.trim().replace(/\s/g, ""))) {
          newErrors.payment_phone = t("validation.paymentPhoneInvalid");
        }
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const nextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(prev + 1, 5));
      return true;
    }
    return false;
  };

  const prevStep = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const goToStep = (step: number) => {
    if (step < currentStep) {
      setCurrentStep(step);
    } else {
      // Validate all intermediate steps
      for (let s = currentStep; s < step; s++) {
        if (!validateStep(s)) return;
      }
      setCurrentStep(step);
    }
  };

  const submit = async () => {
    if (!validateStep(5)) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const res = await commercialApi.submitStore(formData);
      if (res.success) {
        setSubmitSuccess(true);
      } else {
        setSubmitError(res.message || t("errors.submitFailed"));
      }
    } catch (err) {
      if (err instanceof ApiError) {
        const mappedMsg = isKnownErrorCode(err.code) ? t(`errors.${err.code}`) : err.message;
        setSubmitError(mappedMsg);
        
        // Handle validation errors from backend if any
        if (err.errors) {
          const backendErrors: Record<string, string> = {};
          Object.entries(err.errors).forEach(([key, val]) => {
            if (Array.isArray(val) && val.length > 0) {
              backendErrors[key] = val[0];
            }
          });
          setErrors(backendErrors);
        }
      } else {
        setSubmitError(t("errors.network"));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const reset = () => {
    setFormData(DEFAULT_FORM_DATA);
    setErrors({});
    setSubmitError(null);
    setSubmitSuccess(false);
    setCurrentStep(1);
  };

  return {
    currentStep,
    totalSteps: 5,
    formData,
    errors,
    isSubmitting,
    submitError,
    submitSuccess,
    setField,
    nextStep,
    prevStep,
    goToStep,
    submit,
    reset,
  };
}
