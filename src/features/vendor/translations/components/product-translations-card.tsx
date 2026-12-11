"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Languages } from "@/components/icons";
import { Badge, Button, Card, Section, Skeleton } from "@/design-system";
import { LOCALE_META, isLocale } from "@/i18n/locales";
import type { ProductDetail } from "@/features/vendor/catalog/contract";
import { useProductTranslationStatus } from "../hooks";
import { LocaleStatusBadge } from "./badges";

/**
 * The way from a product page to its translations: the language it is
 * written in, where each target language stands, and what waits on the
 * seller (new machine translations, refused proposals).
 */
export function ProductTranslationsCard({ product }: { product: ProductDetail }) {
  const t = useTranslations("vendorTranslations.card");
  const status = useProductTranslationStatus(product);
  const row = status.data ?? null;
  const source = row?.sourceLocale ?? product.sourceLocale;
  const optOut = row?.optOut ?? product.translationOptOut;
  const href = `/vendor/products/${product.id}/translations`;

  return (
    <Card className="@container">
      <Section title={t("title")} description={t("description")} headingLevel={2}>
        <dl className="flex flex-col gap-2 text-body">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-foreground-muted">{t("source")}</dt>
            <dd className="text-right font-medium text-foreground">
              {source
                ? isLocale(source)
                  ? LOCALE_META[source].label
                  : source.toUpperCase()
                : t("sourceUnknown")}
            </dd>
          </div>
          {optOut ? (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-foreground-muted">{t("automatic")}</dt>
              <dd>
                <Badge tone="neutral">{t("optedOut")}</Badge>
              </dd>
            </div>
          ) : status.isPending ? (
            <div className="flex flex-col gap-2" aria-busy="true">
              <dt className="sr-only">{t("loading")}</dt>
              <dd className="flex flex-col gap-2">
                <Skeleton className="h-5 w-full" />
              </dd>
            </div>
          ) : (
            row?.locales.map((entry) => (
              <div key={entry.locale} className="flex items-center justify-between gap-4">
                <dt className="text-foreground-muted" lang={entry.locale}>
                  {entry.name}
                </dt>
                <dd className="flex flex-wrap items-center justify-end gap-1.5">
                  {entry.counts.new > 0 && (
                    <Badge tone="info">{t("new", { count: entry.counts.new })}</Badge>
                  )}
                  {entry.counts.rejected > 0 && (
                    <Badge tone="danger">{t("rejected", { count: entry.counts.rejected })}</Badge>
                  )}
                  <LocaleStatusBadge status={entry.status} />
                </dd>
              </div>
            ))
          )}
        </dl>
        <Button asChild icon={Languages} className="self-start">
          <Link href={href}>{t("manage")}</Link>
        </Button>
      </Section>
    </Card>
  );
}
