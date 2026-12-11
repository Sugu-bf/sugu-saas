import { CircleHelp, type AppIcon } from "@/components/icons";
import frStatusMessages from "../../../messages/fr/status.json";
import type { Tone } from "../primitives/badge";

/**
 * Tone and icon of a status. Its words live in the `status` namespace of the
 * catalogues (`messages/<locale>/status.json`, key `<domain>.<code>.label`
 * and optional `<domain>.<code>.description`), never in the registry.
 */
export interface StatusDefinition {
  tone: Tone;
  icon: AppIcon;
}

export interface ResolvedStatus extends StatusDefinition {
  /** Canonical code, after alias resolution. For unknown input: the raw input. */
  code: string;
  /** False when the backend sent a code this registry does not know. */
  known: boolean;
  /** Label shown to the user, in the translator's language (French without one). */
  label: string;
  /** Optional sentence explaining the state (tooltips, detail pages). */
  description?: string;
}

/**
 * A translator bound to the `status` namespace: `useStatusTranslator()` on
 * the client, `getStatusTranslator()` on the server. Without one, labels are
 * the French reference.
 */
export interface StatusTranslator {
  (key: string, values?: Record<string, string>): string;
  has?: (key: string) => boolean;
}

export interface StatusRegistry<Code extends string = string> {
  readonly domain: string;
  /** Key of the domain in the `status` namespace (camelCase of `domain`). */
  readonly messageKey: string;
  /** Canonical codes, in lifecycle order. */
  readonly codes: readonly Code[];
  resolve(code: string | number | null | undefined, t?: StatusTranslator): ResolvedStatus;
  has(code: string | number | null | undefined): boolean;
  /** `{ value, label }` pairs for filters, in lifecycle order. */
  options(t?: StatusTranslator): Array<{ value: Code; label: string }>;
}

type StatusTexts = { label: string; description?: string };
const FR = frStatusMessages as unknown as Record<string, Record<string, StatusTexts | string>>;

export const UNKNOWN_STATUS_LABEL = frStatusMessages.unknown.label;

/** French reference translator (also the fallback when no translator is given). */
const frenchStatusTranslator: StatusTranslator = Object.assign(
  (key: string, values?: Record<string, string>) => {
    const [domain, code, field] = key.split(".");
    const entry = FR[domain]?.[code];
    const text = field === undefined ? (typeof entry === "string" ? entry : key) : typeof entry === "object" ? (entry[field as keyof StatusTexts] ?? key) : key;
    return values ? text.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match) : text;
  },
  {
    has: (key: string) => {
      const [domain, code, field] = key.split(".");
      const entry = FR[domain]?.[code];
      if (field === undefined) return typeof entry === "string";
      return typeof entry === "object" && typeof entry[field as keyof StatusTexts] === "string";
    },
  },
);

function camelCase(domain: string): string {
  return domain.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
}

interface RegistryConfig<Code extends string> {
  domain: string;
  /** Canonical codes: the backend enum values. */
  statuses: Record<Code, StatusDefinition>;
  /**
   * Other spellings the API emits for the same state (controller
   * projections, integer-backed enums). Never used to invent a state.
   */
  aliases?: Record<string, NoInfer<Code>>;
}

/**
 * One registry per business domain. An unknown code is reported as
 * unknown — it is never folded into "En attente" or any other real state.
 */
export function defineStatusRegistry<Code extends string>(config: RegistryConfig<Code>): StatusRegistry<Code> {
  const { domain, statuses, aliases = {} } = config;
  const codes = Object.keys(statuses) as Code[];
  const messageKey = camelCase(domain);

  function canonical(input: string | number | null | undefined): Code | null {
    if (input === null || input === undefined) return null;
    const key = String(input).trim().toLowerCase();
    if (key === "") return null;
    if (Object.prototype.hasOwnProperty.call(statuses, key)) return key as Code;
    if (Object.prototype.hasOwnProperty.call(aliases, key)) return aliases[key];
    return null;
  }

  function label(code: Code, t: StatusTranslator): string {
    return t(`${messageKey}.${code}.label`);
  }

  function description(code: Code, t: StatusTranslator): string | undefined {
    const key = `${messageKey}.${code}.description`;
    // Only some statuses have a description: ask the French reference, which
    // every other language mirrors (catalog parity test).
    return frenchStatusTranslator.has?.(key) ? t(key) : undefined;
  }

  return {
    domain,
    messageKey,
    codes,
    has: (input) => canonical(input) !== null,
    resolve(input, t = frenchStatusTranslator) {
      const code = canonical(input);
      if (code !== null) {
        const resolved: ResolvedStatus = { ...statuses[code], code, known: true, label: label(code, t) };
        const text = description(code, t);
        if (text !== undefined) resolved.description = text;
        return resolved;
      }
      const raw = input === null || input === undefined ? "" : String(input);
      return {
        code: raw,
        known: false,
        label: t("unknown.label"),
        tone: "neutral",
        icon: CircleHelp,
        description: raw === "" ? t("unknown.empty") : t("unknown.unrecognized", { code: raw }),
      };
    },
    options: (t = frenchStatusTranslator) => codes.map((code) => ({ value: code, label: label(code, t) })),
  };
}
