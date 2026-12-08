/**
 * Structure of the public marketing pages. The texts live in the
 * `marketing.pages.<messageKey>` messages (messages/<locale>/marketing.json):
 * this file only keeps what does not depend on the language — path, link,
 * and the order of the features, outcomes and questions.
 */
export interface MarketingFeature {
  title: string;
  description: string;
}

export interface MarketingFaq {
  question: string;
  answer: string;
}

/** A page once its texts are resolved in the current language. */
export interface MarketingPageContent {
  path: string;
  eyebrow: string;
  title: string;
  description: string;
  promise: string;
  features: MarketingFeature[];
  outcomes: string[];
  ctaLabel: string;
  ctaHref: string;
  faqs?: MarketingFaq[];
}

interface MarketingPageStructure {
  path: string;
  /** Key under `marketing.pages`. */
  messageKey: "sellers" | "agencies" | "couriers" | "features" | "pricing" | "faq";
  ctaHref: string;
  features: readonly string[];
  outcomes: readonly string[];
  faqs?: readonly string[];
}

export const marketingPages = {
  vendeurs: {
    path: "/vendeurs",
    messageKey: "sellers",
    ctaHref: "/login",
    features: ["catalog", "orders", "delivery", "revenue"],
    outcomes: ["fewerMisses", "alignedTeam", "predictable"],
  },
  "agences-de-livraison": {
    path: "/agences-de-livraison",
    messageKey: "agencies",
    ctaHref: "/login",
    features: ["assignment", "tracking", "team", "history"],
    outcomes: ["responsibilities", "fewerCalls", "traceability"],
  },
  coursiers: {
    path: "/coursiers",
    messageKey: "couriers",
    ctaHref: "/signup/driver",
    features: ["missions", "steps", "validation", "earnings"],
    outcomes: ["lessScattered", "mobile", "history"],
  },
  fonctionnalites: {
    path: "/fonctionnalites",
    messageKey: "features",
    ctaHref: "/#flow",
    features: ["products", "orders", "delivery", "payments", "messaging", "stats"],
    outcomes: ["truth", "roles", "mobile"],
  },
  tarifs: {
    path: "/tarifs",
    messageKey: "pricing",
    ctaHref: "/#final",
    features: ["seller", "agency", "courier", "support"],
    outcomes: ["adapted", "scope", "contact"],
  },
  faq: {
    path: "/faq",
    messageKey: "faq",
    ctaHref: "/login",
    features: ["sellers", "agencies", "couriers"],
    outcomes: ["perRole", "protected", "linked"],
    faqs: ["who", "sameSpace", "joinAgency", "replaceMarketplace", "payments"],
  },
} as const satisfies Record<string, MarketingPageStructure>;

export type MarketingPageKey = keyof typeof marketingPages;

/** The raw messages of one page (`marketing.pages.<messageKey>`). */
export interface MarketingPageMessages {
  metaTitle: string;
  eyebrow: string;
  title: string;
  description: string;
  promise: string;
  features: Record<string, MarketingFeature>;
  outcomes: Record<string, string>;
  ctaLabel: string;
  faqs?: Record<string, MarketingFaq>;
}

/**
 * Builds a page from its structure and its messages in the current
 * language (read with `t.raw("pages.<messageKey>")`).
 */
export function resolveMarketingPage(
  key: MarketingPageKey,
  messages: MarketingPageMessages,
): MarketingPageContent & { metaTitle: string } {
  const page: MarketingPageStructure = marketingPages[key];
  return {
    path: page.path,
    ctaHref: page.ctaHref,
    metaTitle: messages.metaTitle,
    eyebrow: messages.eyebrow,
    title: messages.title,
    description: messages.description,
    promise: messages.promise,
    ctaLabel: messages.ctaLabel,
    features: page.features.map((id) => messages.features[id]),
    outcomes: page.outcomes.map((id) => messages.outcomes[id]),
    faqs: page.faqs?.flatMap((id) => {
      const faq = messages.faqs?.[id];
      return faq ? [faq] : [];
    }),
  };
}
