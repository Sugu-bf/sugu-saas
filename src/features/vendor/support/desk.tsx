"use client";

import { createContext, useContext, type ReactNode } from "react";
import { sellerSeesLanaya } from "@/lib/auth/session-user";
import type { User } from "@/types";
import { TICKET_CATEGORIES } from "./contract";
import { supportText } from "./i18n";

// ============================================================
// Support — which desk the screen talks to. The same screen serves
// the seller (tickets of their stores, answered by the SUGU team)
// and the Lanabaga (requests to the programme, answered by the
// Lanaya team, DEC-35). Laravel decides who reads what; the desk
// only says where to ask and how the form names things.
// ============================================================

/** A choice of the form; its label is read with `kindLabel`. */
export interface SupportKind {
  value: string;
}

/**
 * Who answers, how the form names its list, what an empty list and the form
 * say: `vendor.support.desk.<id>` (`team`, `kindLabel`, `kindPlaceholder`,
 * `empty`, and `formNotice` when the desk has one).
 */
export interface SupportDesk {
  id: "seller" | "lanabaga";
  /** API path of the tickets, read through the BFF. */
  apiBase: string;
  /** Page of the portal that shows them. */
  route: string;
  kinds: readonly SupportKind[];
  /** A seller's ticket is tied to their store. */
  needsStore: boolean;
  /** Something is said above the form of a new request. */
  formNotice: boolean;
}

/** `LanayaTicketTopic::forSeller()`, in the same list as the categories (DEC-35). */
const SELLER_PROGRAMME_KINDS: SupportKind[] = [{ value: "lanaya:my_lanabaga" }, { value: "lanaya:conduct" }];

export const SELLER_DESK: SupportDesk = {
  id: "seller",
  apiBase: "sellers/support/tickets",
  route: "/vendor/tickets",
  kinds: [...TICKET_CATEGORIES, ...SELLER_PROGRAMME_KINDS],
  needsStore: true,
  formNotice: false,
};

/** `LanayaTicketTopic::forLanabaga()`. Labels: `vendor.support.topics.<value>`. */
export const LANABAGA_TOPICS: SupportKind[] = [
  { value: "application" },
  { value: "documents" },
  { value: "agreement" },
  { value: "stores" },
  { value: "orders" },
  { value: "account" },
  { value: "conduct" },
  { value: "other" },
];

export const LANABAGA_DESK: SupportDesk = {
  id: "lanabaga",
  apiBase: "lanaya/me/tickets",
  route: "/lanabaga/support",
  // « Sujet » is the title of the request: the list is its theme (`kindLabel`).
  kinds: LANABAGA_TOPICS,
  needsStore: false,
  formNotice: true,
};

const DeskContext = createContext<SupportDesk>(SELLER_DESK);

export function SupportDeskProvider({ desk, children }: { desk: SupportDesk; children: ReactNode }) {
  return <DeskContext.Provider value={desk}>{children}</DeskContext.Provider>;
}

export const useSupportDesk = (): SupportDesk => useContext(DeskContext);

/**
 * The kinds the form offers this account: a seller sees the programme ones
 * only once linked to it (DEC-38); Laravel refuses them to anyone else.
 */
export function deskKinds(desk: SupportDesk, user?: Pick<User, "lanaya_seller"> | null): readonly SupportKind[] {
  if (desk.id !== "seller" || (user && sellerSeesLanaya(user))) return desk.kinds;
  return desk.kinds.filter((kind) => !kind.value.startsWith("lanaya:"));
}

/** The label of a kind of the form, in the language of the screen. */
export function kindLabel(desk: SupportDesk, value: string, locale?: string): string {
  const t = supportText(locale);
  if (desk.id === "lanabaga") {
    const topic = LANABAGA_TOPIC_KEYS.find((key) => key === value);
    return topic ? t(`topics.${topic}`) : value;
  }
  if (value.startsWith("lanaya:")) {
    const topic = PROGRAMME_KEYS.find((key) => `lanaya:${key}` === value);
    return topic ? t("programmeTopic", { topic: t(`programmeKinds.${topic}`) }) : t("programme");
  }
  const category = CATEGORY_KEYS.find((key) => key === value);
  return category ? t(`categories.${category}`) : value;
}

const LANABAGA_TOPIC_KEYS = ["application", "documents", "agreement", "stores", "orders", "account", "conduct", "other"] as const;
const PROGRAMME_KEYS = ["my_lanabaga", "conduct"] as const;
const CATEGORY_KEYS = TICKET_CATEGORIES.map((category) => category.value);

/** The fields Laravel reads for the kind chosen in the form. */
export function kindFields(desk: SupportDesk, value: string): Record<string, string> {
  if (desk.id === "lanabaga") return { topic: value };
  if (value.startsWith("lanaya:")) return { category: "lanaya", topic: value.slice("lanaya:".length) };
  return { category: value };
}
