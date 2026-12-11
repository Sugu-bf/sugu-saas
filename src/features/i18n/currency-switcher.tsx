"use client";

import { Fragment, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Coins } from "@/components/icons";
import { toast } from "sonner";
import { Button, DropdownMenu, DropdownMenuItem, DropdownMenuSeparator } from "@/design-system";
import { splitCurrencies } from "@/i18n/currency";
import { useDisplayCurrency } from "@/i18n/currency-provider";
import { CURRENCY_COOKIE } from "@/i18n/preferences";
import { cn } from "@/lib/utils";

/**
 * Enregistre la devise d'affichage : sur le compte si une session est
 * ouverte, sinon sur ce navigateur (et sur le compte à la prochaine
 * connexion). Le dernier choix explicite gagne, comme pour la langue.
 */
export async function saveCurrencyChoice(code: string): Promise<boolean> {
  try {
    const response = await fetch("/api/auth/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currency: code }),
      credentials: "same-origin",
    });
    return response.ok;
  } catch {
    // Réseau indisponible : on pose au moins le cookie localement.
    document.cookie = `${CURRENCY_COOKIE}=${code}; Path=/; Max-Age=31536000; SameSite=Lax`;
    return true;
  }
}

interface CurrencySwitcherProps {
  className?: string;
}

/**
 * Sélecteur compact de la devise d'affichage (barre du haut, à côté du
 * sélecteur de langue). Devises africaines d'abord, puis l'euro et le
 * dollar. Les montants restent payés en FCFA : l'autre devise n'est qu'un
 * équivalent indicatif.
 */
export function CurrencySwitcher({ className }: CurrencySwitcherProps) {
  const t = useTranslations("currency");
  const { currency, currencies, ensureCurrencies, setCurrency } = useDisplayCurrency();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [pending, startTransition] = useTransition();
  const { african, international } = splitCurrencies(currencies);
  const groups = [african, international].filter((group) => group.length > 0);

  const onOpenChange = (open: boolean) => {
    if (!open || currencies.length > 0) return;
    setLoading(true);
    void ensureCurrencies().finally(() => setLoading(false));
  };

  const select = (code: string) => {
    if (code === currency || pending) return;
    const previous = currency;
    setCurrency(code);
    startTransition(async () => {
      if (!(await saveCurrencyChoice(code))) {
        setCurrency(previous);
        toast.error(t("switcher.failed"));
        return;
      }
      // Les composants serveur se rendent à nouveau avec la nouvelle devise.
      router.refresh();
    });
  };

  return (
    <DropdownMenu
      className="w-64"
      onOpenChange={onOpenChange}
      trigger={
        <Button
          variant="quiet"
          aria-label={t("switcher.current", { currency })}
          title={t("switcher.label")}
          className={cn(
            "gap-1 px-1.5 text-sm font-semibold touch:px-1.5",
            pending && "opacity-60",
            className,
          )}
          data-testid="currency-switcher"
        >
          <Coins aria-hidden className="size-4 opacity-70" />
          <span>{currency}</span>
        </Button>
      }
    >
      <p className="px-2 py-1.5 text-meta font-medium text-foreground-subtle">
        {t("switcher.label")}
      </p>
      <DropdownMenuSeparator />
      {groups.length === 0 && (
        <p className="px-2 py-1.5 text-meta text-foreground-muted">
          {loading ? t("switcher.loading") : t("switcher.unavailable")}
        </p>
      )}
      {groups.map((group, index) => (
        <Fragment key={index}>
          {index > 0 && <DropdownMenuSeparator />}
          {group.map((entry) => (
            <DropdownMenuItem key={entry.code} asChild onSelect={() => select(entry.code)}>
              <div role="menuitemradio" aria-checked={entry.code === currency}>
                <Check
                  aria-hidden
                  className={cn(
                    "size-4 shrink-0",
                    entry.code === currency ? "opacity-100" : "opacity-0",
                  )}
                />
                <span className="w-10 shrink-0 font-semibold tabular-nums">{entry.code}</span>
                <span className="truncate text-foreground-muted">{entry.name}</span>
              </div>
            </DropdownMenuItem>
          ))}
        </Fragment>
      ))}
      <DropdownMenuSeparator />
      <p className="px-2 py-1.5 text-meta text-foreground-muted">{t("switcher.note")}</p>
    </DropdownMenu>
  );
}
