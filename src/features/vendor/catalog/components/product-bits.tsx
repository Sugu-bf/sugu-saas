"use client";

import { useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { ImageOff, Package } from "@/components/icons";
import { Badge, StatusBadge, cn, stockStatus, useStatusTranslator } from "@/design-system";
import { formatNumber } from "@/i18n/format";

/**
 * A product picture, in whatever box its parent gives it (`relative` and
 * sized). Two cases are told apart and neither shows a stand-in photo:
 * the product has no picture (neutral mark), or it has one that does not
 * load (broken mark, named for assistive technology). `caption` writes
 * which of the two under the mark, where the box is large enough to read.
 */
export function ProductImage({
  src,
  alt,
  sizes,
  fit = "cover",
  caption = false,
  className,
}: {
  src: string | null;
  alt: string;
  sizes: string;
  fit?: "cover" | "contain";
  caption?: boolean;
  className?: string;
}) {
  const t = useTranslations("vendorCatalog.bits");
  const [failed, setFailed] = useState<string | null>(null);
  const MARK = "flex size-full flex-col items-center justify-center gap-1.5 text-foreground-subtle";

  if (!src) {
    return (
      <span className={cn(MARK, className)}>
        <Package className="size-[38%] max-h-8 max-w-8" strokeWidth={1.5} aria-hidden="true" />
        {caption && <span className="text-meta text-foreground-muted">{t("noPhoto")}</span>}
      </span>
    );
  }
  if (failed === src) {
    return (
      <span role="img" aria-label={t("imageUnavailable")} className={cn(MARK, className)}>
        <ImageOff className="size-[38%] max-h-8 max-w-8" strokeWidth={1.5} aria-hidden="true" />
        {caption && (
          <span aria-hidden="true" className="text-meta text-foreground-muted">
            {t("imageUnavailable")}
          </span>
        )}
      </span>
    );
  }
  return <Image src={src} alt={alt} fill sizes={sizes} onError={() => setFailed(src)} className={cn(fit === "cover" ? "object-cover" : "object-contain", className)} />;
}

const SIZE = { sm: "size-10", md: "size-12", lg: "size-20" } as const;

/** Small square picture of a product, for rows and summaries. */
export function ProductThumb({ src, size = "sm", className }: { src: string | null; size?: keyof typeof SIZE; className?: string }) {
  return (
    <span className={cn("relative block shrink-0 overflow-hidden rounded-control border border-border bg-surface-subtle", SIZE[size], className)}>
      <ProductImage src={src} alt="" sizes="80px" />
    </span>
  );
}

/** A count of units, in the language of the screen. */
export function formatUnits(value: number, locale: string): string {
  return formatNumber(value, { locale });
}

/**
 * The stock of a product on a card, in one line: what is left while all is
 * well, an alert once it runs low or out. `StockCell` is its counterpart in
 * a table, where the number keeps a column of its own.
 */
export function StockLine({ stock, level, className }: { stock: number | null; level: string | null; className?: string }) {
  const t = useTranslations("vendorCatalog.bits");
  const ts = useStatusTranslator();
  const locale = useLocale();
  if (stock === null) return <span className={cn("text-label font-normal text-foreground-muted", className)}>{t("stockUnknown")}</span>;

  const status = level ? stockStatus.resolve(level, ts) : null;
  if (status?.code === "out_of_stock" || status?.code === "low_stock") {
    return (
      <Badge tone={status.tone} icon={status.icon} data-status={status.code} className={className}>
        {status.code === "out_of_stock" ? t("outOfStock") : t("lowStock", { label: status.label, stock: formatUnits(stock, locale) })}
      </Badge>
    );
  }
  return (
    <span
      data-status={status?.code}
      className={cn("text-label whitespace-nowrap tabular-nums", status?.code === "in_stock" ? "text-success-fg" : "text-foreground-muted", className)}
    >
      {t("inStock", { stock: formatUnits(stock, locale) })}
    </span>
  );
}

/** Units in stock with their level, on one line; a dash when the backend gave no stock. */
export function StockCell({ stock, level, className }: { stock: number | null; level: string | null; className?: string }) {
  const locale = useLocale();
  if (stock === null) return <span className="text-foreground-muted">—</span>;
  return (
    <span className={cn("inline-flex items-center justify-end gap-2 whitespace-nowrap", className)}>
      <span className="font-medium tabular-nums">{formatUnits(stock, locale)}</span>
      {level && <StatusBadge domain="stock" code={level} />}
    </span>
  );
}
