"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { BASE_CURRENCY, parseCurrencies, resolveCurrency, type DisplayCurrency } from "./currency";

// ============================================================
// Devise d'affichage de l'écran.
//
// Le serveur lit le cookie `sugu_currency` (pages dynamiques) et, si une
// devise autre que le FCFA est choisie, la liste des devises : serveur et
// navigateur rendent donc exactement la même chose (pas d'écart à
// l'hydratation). Devise inconnue ou plus proposée → XOF.
// ============================================================

export interface CurrencyContextValue {
  /** Code de la devise affichée ; XOF tant qu'aucune autre n'est valable. */
  currency: string;
  /** Devises proposées, dans l'ordre de l'API (priorité africaine). Vide tant qu'elles ne sont pas chargées. */
  currencies: DisplayCurrency[];
  /** Unités de la devise affichée pour 1 XOF (1 pour le XOF). */
  rate: number;
  /** La devise affichée, ou null pour le XOF. */
  entry: DisplayCurrency | null;
  /** Charge la liste si le serveur ne l'a pas rendue (ouverture d'un sélecteur). */
  ensureCurrencies: () => Promise<DisplayCurrency[]>;
  /** Affiche tout de suite une devise (le sélecteur l'enregistre ensuite). */
  setCurrency: (code: string) => void;
}

const FALLBACK: CurrencyContextValue = {
  currency: BASE_CURRENCY,
  currencies: [],
  rate: 1,
  entry: null,
  ensureCurrencies: async () => [],
  setCurrency: () => {},
};

const CurrencyContext = createContext<CurrencyContextValue>(FALLBACK);

export interface CurrencyProviderProps {
  /** Valeur du cookie `sugu_currency` (peut être absente ou périmée). */
  currency?: string | null;
  /** Liste rendue par le serveur (vide si le FCFA est choisi ou l'API absente). */
  currencies?: DisplayCurrency[];
  children: ReactNode;
}

export function CurrencyProvider({
  currency: cookieCurrency = null,
  currencies: initial = [],
  children,
}: CurrencyProviderProps) {
  const [loaded, setLoaded] = useState<DisplayCurrency[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  // A new server render (router.refresh after a choice) replaces the optimistic choice.
  const [seenCookie, setSeenCookie] = useState(cookieCurrency);
  if (seenCookie !== cookieCurrency) {
    setSeenCookie(cookieCurrency);
    setChosen(null);
  }

  const currencies = initial.length > 0 ? initial : loaded;
  const pending = useRef<Promise<DisplayCurrency[]> | null>(null);

  const ensureCurrencies = useCallback(async () => {
    if (currencies.length > 0) return currencies;
    pending.current ??= fetch("/api/currencies", {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => parseCurrencies(json))
      .catch(() => [] as DisplayCurrency[])
      .then((list) => {
        // A failed load may be retried at the next opening.
        if (list.length === 0) pending.current = null;
        else setLoaded(list);
        return list;
      });
    return pending.current;
  }, [currencies]);

  const value = useMemo<CurrencyContextValue>(() => {
    const entry = resolveCurrency(chosen ?? cookieCurrency, currencies);
    const shown = entry && entry.code !== BASE_CURRENCY ? entry : null;
    return {
      currency: shown?.code ?? BASE_CURRENCY,
      currencies,
      rate: shown?.rate ?? 1,
      entry: shown,
      ensureCurrencies,
      setCurrency: (code: string) => setChosen(code.toUpperCase()),
    };
  }, [chosen, cookieCurrency, currencies, ensureCurrencies]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

/** Devise d'affichage courante. Hors fournisseur : XOF, sans équivalent. */
export function useDisplayCurrency(): CurrencyContextValue {
  return useContext(CurrencyContext);
}
