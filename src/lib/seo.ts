import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { DEFAULT_LOCALE, LOCALE_META, intlLocale, normalizeLocale } from "@/i18n/locales";
import frMarketing from "../../messages/fr/marketing.json";
import { IS_STAGING, PUBLIC_PORTAL_URL } from "./env/public-domains";

export { IS_STAGING };
export const SUGU_PRO_URL = PUBLIC_PORTAL_URL;
export const SUGU_PRO_NAME = "Feredia Partenaires";
export const PUBLISHER = { name: "SCYENS SARL", url: "https://scyens.com/" } as const;
export const SUGU_ORGANIZATION_ID = `${PUBLISHER.url}#organization`;
/**
 * Purpose-built 1200x630 social card. The dashboard mockup it used to point at
 * is a 640x640 square — it was declared as 1200x630 and cropped badly by every
 * `summary_large_image` consumer.
 */
export const SUGU_PRO_OG_IMAGE = `${SUGU_PRO_URL}/feredia-partenaires-apercu.png`;

/**
 * Language-dependent texts of the structured data and social cards. The
 * defaults (French catalogue) keep the JSON-LD helpers usable without a request.
 */
export interface SeoContext {
  /** Intl tag, e.g. "fr-BF" (schema.org `inLanguage`). */
  inLanguage: string;
  /** Open Graph locale, e.g. "fr_BF". */
  ogLocale: string;
  siteName: string;
  ogImageAlt: string;
  serviceType: string;
  serviceDescription: string;
  areaServed: string;
}

const DEFAULT_SEO_CONTEXT: SeoContext = {
  inLanguage: LOCALE_META[DEFAULT_LOCALE].intl,
  ogLocale: LOCALE_META[DEFAULT_LOCALE].ogLocale,
  siteName: frMarketing.seo.siteName,
  ogImageAlt: frMarketing.seo.ogImageAlt,
  serviceType: frMarketing.seo.serviceType,
  serviceDescription: frMarketing.seo.serviceDescription,
  areaServed: frMarketing.seo.areaServed,
};

/** The SEO texts in the language of the current request (cookie NEXT_LOCALE). */
export async function getSeoContext(): Promise<SeoContext> {
  const locale = normalizeLocale(await getLocale()) ?? DEFAULT_LOCALE;
  const t = await getTranslations("marketing.seo");
  return {
    inLanguage: intlLocale(locale),
    ogLocale: LOCALE_META[locale].ogLocale,
    siteName: t("siteName"),
    ogImageAlt: t("ogImageAlt"),
    serviceType: t("serviceType"),
    serviceDescription: t("serviceDescription"),
    areaServed: t("areaServed"),
  };
}

/** Pass `seo: await getSeoContext()` for the language of the request (og:locale, site name). */
export function createPublicMetadata({
  title,
  description,
  path,
  seo = DEFAULT_SEO_CONTEXT,
}: {
  title: string;
  description: string;
  path: string;
  seo?: SeoContext;
}): Metadata {
  const url = `${SUGU_PRO_URL}${path}`;
  const pageTitle = `${title} | ${seo.siteName}`;

  return {
    title: path === "/" ? { absolute: pageTitle } : title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: pageTitle,
      description,
      url,
      siteName: seo.siteName,
      locale: seo.ogLocale,
      type: "website",
      images: [
        {
          url: SUGU_PRO_OG_IMAGE,
          width: 1200,
          height: 630,
          alt: seo.ogImageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: pageTitle,
      description,
      images: [SUGU_PRO_OG_IMAGE],
    },
    robots: {
      index: !IS_STAGING,
      follow: !IS_STAGING,
      googleBot: {
        index: !IS_STAGING,
        follow: !IS_STAGING,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
  };
}

export function suguOrganizationJsonLd() {
  return {
    "@type": "Organization",
    "@id": SUGU_ORGANIZATION_ID,
    name: PUBLISHER.name,
    url: PUBLISHER.url,
  };
}

export function suguProWebSiteJsonLd(seo: SeoContext = DEFAULT_SEO_CONTEXT) {
  return {
    "@type": "WebSite",
    "@id": `${SUGU_PRO_URL}/#website`,
    name: seo.siteName,
    alternateName: "pro.feredia.com",
    url: `${SUGU_PRO_URL}/`,
    inLanguage: seo.inLanguage,
    publisher: { "@id": SUGU_ORGANIZATION_ID },
  };
}

export function suguProServiceJsonLd(seo: SeoContext = DEFAULT_SEO_CONTEXT) {
  return {
    "@type": ["Service", "SoftwareApplication"],
    "@id": `${SUGU_PRO_URL}/#service`,
    name: seo.siteName,
    url: `${SUGU_PRO_URL}/`,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    serviceType: seo.serviceType,
    description: seo.serviceDescription,
    provider: { "@id": SUGU_ORGANIZATION_ID },
    areaServed: { "@type": "Place", name: seo.areaServed },
  };
}

export function publicPageJsonLd({
  name,
  description,
  path,
  faqs,
  seo = DEFAULT_SEO_CONTEXT,
}: {
  name: string;
  description: string;
  path: string;
  faqs?: Array<{ question: string; answer: string }>;
  seo?: SeoContext;
}) {
  const url = `${SUGU_PRO_URL}${path}`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      suguOrganizationJsonLd(),
      suguProWebSiteJsonLd(seo),
      suguProServiceJsonLd(seo),
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        name,
        description,
        url,
        isPartOf: { "@id": `${SUGU_PRO_URL}/#website` },
        about: { "@id": `${SUGU_PRO_URL}/#service` },
        inLanguage: seo.inLanguage,
      },
      // Note: Google restricted the FAQ rich result to government and health
      // sites in 2023, so this buys no SERP feature. It is still parsed by Bing
      // and by the LLM crawlers that increasingly drive B2B discovery.
      ...(faqs?.length
        ? [
            {
              "@type": "FAQPage",
              "@id": `${url}#faq`,
              mainEntity: faqs.map((item) => ({
                "@type": "Question",
                name: item.question,
                acceptedAnswer: { "@type": "Answer", text: item.answer },
              })),
            },
          ]
        : []),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: seo.siteName,
            item: `${SUGU_PRO_URL}/`,
          },
          { "@type": "ListItem", position: 2, name, item: url },
        ],
      },
    ],
  };
}
