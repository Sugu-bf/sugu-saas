import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { LOCALE_META, LOCALES, normalizeLocale, DEFAULT_LOCALE } from "@/i18n/locales";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { Providers } from "@/components/providers";
import { CurrencyProvider } from "@/i18n/currency-provider";
import { BASE_CURRENCY, isCurrencyCode } from "@/i18n/currency";
import { CURRENCY_COOKIE } from "@/i18n/preferences";
import { fetchCurrencies } from "@/lib/bff/currencies";
import { Toaster } from "sonner";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { IS_STAGING, PUBLISHER, SUGU_PRO_NAME, SUGU_PRO_OG_IMAGE, SUGU_PRO_URL } from "@/lib/seo";
import "./globals.css";

// Served by the portal, not fetched from Google at build: Google may answer
// the build server `/l/font?kit=…&skey=…` addresses that Turbopack (Next
// 16.1) refuses, and the whole build fails (seen on the marketplace).
// Google's latin subset, variable from 300 to 800 (SIL Open Font License).
const plusJakartaSans = localFont({
  src: "./fonts/plus-jakarta-sans-latin-300-800.woff2",
  variable: "--font-plus-jakarta-sans",
  weight: "300 800",
  style: "normal",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const locale = normalizeLocale(await getLocale()) ?? DEFAULT_LOCALE;
  const t = await getTranslations("common.seo");
  return {
    title: {
      default: t("defaultTitle"),
      template: `%s | ${SUGU_PRO_NAME}`,
    },
    description: t("defaultDescription"),
    metadataBase: new URL(SUGU_PRO_URL),
    applicationName: SUGU_PRO_NAME,
    authors: [PUBLISHER],
    creator: PUBLISHER.name,
    publisher: PUBLISHER.name,
    formatDetection: { telephone: false, email: false, address: false },
    openGraph: {
      siteName: SUGU_PRO_NAME,
      locale: LOCALE_META[locale].ogLocale,
      alternateLocale: LOCALES.filter((l) => l !== locale).map((l) => LOCALE_META[l].ogLocale),
      type: "website",
      images: [{ url: SUGU_PRO_OG_IMAGE, width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", images: [SUGU_PRO_OG_IMAGE] },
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
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
        { url: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: SUGU_PRO_NAME,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f9fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0f" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Langue du cookie NEXT_LOCALE (sélecteur ou compte) — src/i18n/request.ts.
  const locale = normalizeLocale(await getLocale()) ?? DEFAULT_LOCALE;
  // Devise d'affichage (cookie sugu_currency) : le serveur rend déjà
  // l'équivalent, comme le navigateur — pas d'écart à l'hydratation. La
  // liste n'est chargée que si une autre devise que le FCFA est choisie.
  const cookieCurrency = (await cookies()).get(CURRENCY_COOKIE)?.value?.toUpperCase() ?? null;
  const currency = isCurrencyCode(cookieCurrency) ? cookieCurrency : null;
  const currencies = currency && currency !== BASE_CURRENCY ? await fetchCurrencies(locale) : [];
  return (
    <html lang={locale} dir={LOCALE_META[locale].dir} suppressHydrationWarning>
      <body className={`${plusJakartaSans.className} ${plusJakartaSans.variable} antialiased`}>
        <NextIntlClientProvider>
          <CurrencyProvider currency={currency} currencies={currencies}>
            <Providers>
              {children}
              <Toaster position="top-right" richColors closeButton />
              <InstallPrompt />
            </Providers>
          </CurrencyProvider>
        </NextIntlClientProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
