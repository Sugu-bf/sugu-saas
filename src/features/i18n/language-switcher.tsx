"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Languages } from "@/components/icons";
import { LOCALE_META, LOCALES, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/utils";

interface LanguageSwitcherProps {
  className?: string;
  /** "compact" : FR | EN ; "full" : Français | English. */
  variant?: "compact" | "full";
}

/**
 * Sélecteur « Français / English ».
 *
 * Fonctionne dès la première visite (cookie posé par /api/auth/preferences)
 * et enregistre le choix sur le compte quand une session est ouverte : il
 * revient à la reconnexion, sur tout appareil, et règle la langue des
 * e-mails, SMS et PDF reçus.
 */
export function LanguageSwitcher({ className, variant = "compact" }: LanguageSwitcherProps) {
  const t = useTranslations("common.language");
  const current = useLocale() as Locale;
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function select(locale: Locale) {
    if (locale === current || pending) return;
    startTransition(async () => {
      try {
        await fetch("/api/auth/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ locale }),
          credentials: "same-origin",
        });
      } catch {
        // Réseau indisponible : on pose au moins le cookie localement.
        document.cookie = `NEXT_LOCALE=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`;
      }
      // Les composants serveur se rendent à nouveau dans la nouvelle langue.
      router.refresh();
    });
  }

  return (
    <div
      role="group"
      aria-label={t("label")}
      className={cn("inline-flex items-center gap-1 text-sm", pending && "opacity-60", className)}
    >
      <Languages aria-hidden className="size-4 opacity-70" />
      {LOCALES.map((locale, index) => {
        const meta = LOCALE_META[locale];
        const active = locale === current;
        return (
          <span key={locale} className="inline-flex items-center">
            {index > 0 && (
              <span aria-hidden className="px-1 opacity-50">
                |
              </span>
            )}
            <button
              type="button"
              lang={locale}
              onClick={() => select(locale)}
              aria-pressed={active}
              aria-label={
                active
                  ? t("current", { language: meta.label })
                  : t("switchTo", { language: meta.label })
              }
              className={cn(
                "rounded px-1 font-semibold transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "opacity-100" : "opacity-60 hover:opacity-100",
              )}
            >
              {variant === "full" ? meta.label : meta.short}
            </button>
          </span>
        );
      })}
    </div>
  );
}
