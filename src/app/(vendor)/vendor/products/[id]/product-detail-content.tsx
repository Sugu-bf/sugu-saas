"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Boxes, ImagePlus, Languages, Pencil, Send, Trash2 } from "@/components/icons";
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Money,
  PageHeader,
  Section,
  StatusBadge,
  cn,
} from "@/design-system";
import { formatOrderDateTime } from "@/features/vendor/orders/components/order-bits";
import { ProductImage, formatUnits } from "@/features/vendor/catalog/components/product-bits";
import { usePublicationActions } from "@/features/vendor/catalog/components/publication-actions";
import type { ProductDetail, ProductVariant } from "@/features/vendor/catalog/contract";
import { useDescribeCatalogFailure } from "@/features/vendor/catalog/errors";
import { isOriginCountry } from "@/features/vendor/catalog/form/model";
import { RichText } from "@/features/vendor/catalog/form/rich-text";
import { useDeleteProduct, useSubmitProduct } from "@/features/vendor/catalog/hooks";
import { ProductTranslationsCard } from "@/features/vendor/translations/components/product-translations-card";

/** `App\Enums\Products\ProductCondition` → key of `vendorCatalog.detail.condition`. An unknown value is not shown. */
const CONDITION: Record<string, "new" | "refurbished" | "used" | "sealed" | "likeNew" | "veryGood" | "good" | "acceptable" | "forParts"> = {
  "0": "new",
  new: "new",
  "1": "refurbished",
  "2": "used",
  "3": "sealed",
  "4": "likeNew",
  "5": "veryGood",
  "6": "good",
  "7": "acceptable",
  "8": "forParts",
};

/**
 * What moderation asks of the seller, by product status. Statuses that need
 * no explanation (active, archived) have none.
 */
const MODERATION: Record<string, { tone: "info" | "warning" | "danger"; key: "draft" | "submitted" | "changesRequested" | "rejected" | "suspended" | "unpublished" | "archived" }> = {
  draft: { tone: "info", key: "draft" },
  submitted: { tone: "info", key: "submitted" },
  changes_requested: { tone: "warning", key: "changesRequested" },
  rejected: { tone: "danger", key: "rejected" },
  suspended: { tone: "danger", key: "suspended" },
  unpublished: { tone: "info", key: "unpublished" },
  archived: { tone: "info", key: "archived" },
};

export function ProductDetailContent({ product }: { product: ProductDetail }) {
  const tc = useTranslations("vendorCatalog");
  const t = useTranslations("vendorCatalog.detail");
  const tTranslations = useTranslations("vendorTranslations.card");
  const locale = useLocale();
  const describeFailure = useDescribeCatalogFailure();
  const millimetres = (value: number | null) => (value === null ? "—" : t("centimetres", { value: formatUnits(value / 10, locale) }));
  const router = useRouter();
  const remove = useDeleteProduct();
  const submit = useSubmitProduct();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const publication = usePublicationActions();
  const publicationEntries = publication.entries(product);
  // Back online is the obvious next step for a product the seller took offline.
  const backOnline = publicationEntries.find((entry) => entry.action === "published");
  const otherPublication = publicationEntries.filter((entry) => entry !== backOnline);

  const moderation = MODERATION[product.status];
  const main = product.pictures.find((picture) => picture.isMain) ?? product.pictures[0] ?? null;
  const [shownId, setShownId] = useState<string | null>(null);
  const shown = product.pictures.find((picture) => picture.id === shownId) ?? main;
  // A simple product has one unnamed variant: its stock is the product's.
  const variants = product.hasVariants ? product.variants : [];
  const inventoryHref = `/vendor/inventory?q=${encodeURIComponent(product.sku ?? product.name)}`;

  async function deleteProduct() {
    try {
      await remove.mutateAsync(product.id);
      toast.success(tc("delete.done", { name: product.name }));
      router.push("/vendor/products");
    } catch (error) {
      toast.error(describeFailure(error).message);
      throw error;
    }
  }

  async function submitProduct() {
    try {
      await submit.mutateAsync(product.id);
      toast.success(tc("form.feedback.submitted"));
    } catch (error) {
      // The server says what is missing: the sentence is shown as it is.
      toast.error(describeFailure(error).message);
      throw error;
    }
  }

  const facts: { label: string; value: ReactNode }[] = [];
  if (product.sku) facts.push({ label: t("facts.sku"), value: <span className="break-all">{product.sku}</span> });
  if (product.category) facts.push({ label: t("facts.category"), value: product.category });
  if (product.brand) facts.push({ label: t("facts.brand"), value: product.brand });
  if (product.condition && CONDITION[product.condition]) facts.push({ label: t("facts.condition"), value: t(`condition.${CONDITION[product.condition]}`) });
  if (product.originCountry) {
    const country = product.originCountry;
    facts.push({ label: t("facts.origin"), value: isOriginCountry(country) ? tc(`form.countries.${country}`) : country });
  }
  if (product.weightGrams) facts.push({ label: t("facts.weight"), value: t("grams", { value: formatUnits(product.weightGrams, locale) }) });
  if (product.dimensionsMm) {
    const { length, width, height } = product.dimensionsMm;
    facts.push({ label: t("facts.dimensions"), value: [length, width, height].map(millimetres).join(" × ") });
  }
  if (product.minOrderQuantity > 1) facts.push({ label: t("facts.minOrderQuantity"), value: t("units", { count: product.minOrderQuantity }) });
  if (product.createdAt) facts.push({ label: t("facts.created"), value: formatOrderDateTime(product.createdAt, locale) });
  if (product.updatedAt) facts.push({ label: t("facts.updated"), value: formatOrderDateTime(product.updatedAt, locale) });

  // Under the title: what tells this product from its neighbours in the list.
  const reference = [product.sku, product.category].filter(Boolean).join(" · ");

  return (
    <div className="sugu-ui @container/page mx-auto flex w-full max-w-6xl flex-col gap-4">
      <PageHeader
        title={product.name}
        description={reference || undefined}
        breadcrumbs={[{ label: tc("list.title"), href: "/vendor/products" }, { label: product.name }]}
        titleAddon={<StatusBadge domain="product" code={product.status} />}
        primaryAction={
          product.canSubmit
            ? { label: tc("form.actions.submit"), icon: Send, onSelect: () => setConfirmSubmit(true), disabled: submit.isPending }
            : backOnline
              ? { label: backOnline.label, icon: backOnline.icon, onSelect: backOnline.onSelect, disabled: publication.isPending }
              : { label: t("edit"), icon: Pencil, href: `/vendor/products/${product.id}/edit` }
        }
        secondaryActions={[
          ...(product.canSubmit || backOnline ? [{ label: t("edit"), icon: Pencil, href: `/vendor/products/${product.id}/edit` }] : []),
          ...otherPublication.map((entry) => ({ label: entry.label, icon: entry.icon, onSelect: entry.onSelect, disabled: publication.isPending })),
          { label: t("manageStock"), icon: Boxes, href: inventoryHref },
          { label: tTranslations("action"), icon: Languages, href: `/vendor/products/${product.id}/translations` },
          { label: t("delete"), icon: Trash2, onSelect: () => setConfirmDelete(true), disabled: remove.isPending },
        ]}
      />

      {moderation && (
        <Alert tone={moderation.tone} title={t(`moderation.${moderation.key}.title`)}>
          {t(`moderation.${moderation.key}.body`)}
          {product.moderation?.reason && <span className="mt-1 block font-medium">{tc("form.correction.reason", { reason: product.moderation.reason })}</span>}
          {product.moderation?.note && product.moderation.note !== product.moderation.reason && (
            <span className="mt-1 block">{product.moderation.note}</span>
          )}
        </Alert>
      )}

      {/* From 896px of page: what is sold on two thirds, what files it in the margin.
          Narrower, one column: the facts close the page. */}
      <div className="flex flex-col gap-4 @4xl/page:grid @4xl/page:grid-cols-3 @4xl/page:items-start">
        <div className="flex min-w-0 flex-col gap-4 @4xl/page:col-span-2">
          {/* The product at a glance: its pictures next to its price and stock;
              on a phone, the picture first, across the card. */}
          <Card role="region" aria-label={t("summary")} className="@container">
            <div className="flex flex-col gap-4 @md:flex-row @md:gap-5">
              <div className="flex shrink-0 flex-col gap-2 @md:w-48 @2xl:w-64">
                <div className="relative aspect-[4/3] overflow-hidden rounded-control border border-border bg-surface-subtle @md:aspect-square">
                  <ProductImage
                    src={shown?.url ?? null}
                    alt={shown ? t("photoOf", { name: product.name }) : ""}
                    sizes="(min-width: 1280px) 256px, (min-width: 768px) 192px, 100vw"
                    fit="contain"
                    caption
                  />
                </div>
                {product.pictures.length > 1 && (
                  <ul className="flex flex-wrap gap-1.5" aria-label={tc("form.photos.listLabel")}>
                    {product.pictures.map((picture, index) => (
                      <PictureButton key={picture.id} url={picture.url} number={index + 1} current={picture.id === shown?.id} onSelect={() => setShownId(picture.id)} />
                    ))}
                  </ul>
                )}
                {product.pictures.length === 0 && (
                  <Button asChild size="compact" icon={ImagePlus} className="self-start">
                    <Link href={`/vendor/products/${product.id}/edit?step=photos`}>{tc("form.photos.addPhotos")}</Link>
                  </Button>
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-4">
                <dl>
                  <div>
                    <dt className="text-label text-foreground-muted">{tc("form.fields.price")}</dt>
                    <dd className="flex flex-wrap items-baseline gap-x-2">
                      <Money francs={product.priceFrancs} className="text-kpi text-foreground" />
                      {product.compareAtFrancs !== null && (
                        <span className="text-body text-foreground-muted line-through">
                          <span className="sr-only">{t("compareAt")}</span>
                          <Money francs={product.compareAtFrancs} />
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
                <dl className="grid grid-cols-2 gap-x-6 border-t border-border pt-3">
                  <div className={cn(variants.length === 0 && "col-span-2")}>
                    <dt className="text-label text-foreground-muted">{tc("form.fields.stock")}</dt>
                    <dd className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-section-title text-foreground tabular-nums">
                        {product.stock === null ? t("stockUnknown") : t("units", { count: product.stock })}
                      </span>
                      {product.stockLevel && <StatusBadge domain="stock" code={product.stockLevel} />}
                    </dd>
                  </div>
                  {variants.length > 0 && (
                    <div>
                      <dt className="text-label text-foreground-muted">{tc("form.fields.variants")}</dt>
                      <dd className="mt-0.5 text-section-title text-foreground tabular-nums">{variants.length}</dd>
                    </div>
                  )}
                </dl>

                {product.shortDescription && <p className="border-t border-border pt-3 text-body text-foreground">{product.shortDescription}</p>}

                {product.bulkPrices.length > 0 && (
                  <div className="flex flex-col gap-1 border-t border-border pt-3">
                    <p className="text-label text-foreground-muted">{tc("form.fields.tiers")}</p>
                    <ul className="flex flex-col">
                      {product.bulkPrices.map((tier) => (
                        <li key={tier.id} className="flex items-baseline justify-between gap-4 py-0.5 text-body text-foreground">
                          <span>{t("tierFrom", { count: tier.minQuantity })}</span>
                          <Money francs={tier.priceFrancs} className="font-medium" />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </Card>

          {variants.length > 0 && (
            <Card flush className="@container overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 p-4 pb-3">
                <div>
                  <h2 className="text-section-title text-foreground">{tc("form.fields.variants")}</h2>
                  <p className="text-body text-foreground-muted">{t("variantsCount", { count: variants.length })}</p>
                </div>
                <Button asChild size="compact" icon={Boxes}>
                  <Link href={inventoryHref}>{tc("stock.adjust.title")}</Link>
                </Button>
              </div>
              <ul className="divide-y divide-border border-t border-border" aria-label={tc("form.variants.listLabel")}>
                {variants.map((variant) => (
                  <VariantRow key={variant.id} variant={variant} />
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <Section title={tc("form.fields.descriptionHtml")}>
              {product.descriptionHtml ? (
                <RichText html={product.descriptionHtml} />
              ) : (
                <p className="text-body text-foreground-muted">{t("noDescription")}</p>
              )}
            </Section>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
        {facts.length > 0 && (
          <Card className="@container">
            <Section title={tc("form.steps.informations")}>
              {/* One fact a line, its value at the end; two columns of them where the card is wide. */}
              <dl className="grid gap-x-8 @xl:grid-cols-2">
                {facts.map((fact) => (
                  <div
                    key={fact.label}
                    className="flex min-w-0 items-baseline justify-between gap-4 border-t border-border py-2 first:border-t-0 first:pt-0 @xl:[&:nth-child(2)]:border-t-0 @xl:[&:nth-child(2)]:pt-0"
                  >
                    <dt className="shrink-0 text-body text-foreground-muted">{fact.label}</dt>
                    <dd className="min-w-0 text-right text-body font-medium break-words text-foreground">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            </Section>
          </Card>
        )}
        <ProductTranslationsCard product={product} />
        </div>
      </div>

      <ConfirmDialog
        open={confirmSubmit}
        onOpenChange={setConfirmSubmit}
        title={t("submitDialog.title")}
        description={t("submitDialog.description")}
        confirmLabel={tc("form.actions.submit")}
        confirmIcon={Send}
        onConfirm={submitProduct}
      />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={tc("delete.title", { name: product.name })}
        description={tc("delete.description")}
        confirmLabel={tc("delete.confirm")}
        confirmIcon={Trash2}
        cancelLabel={tc("delete.cancel")}
        tone="danger"
        onConfirm={deleteProduct}
      />

      {publication.dialog}
    </div>
  );
}

/** One of the product pictures, shown in the summary when chosen. */
function PictureButton({ url, number, current, onSelect }: { url: string; number: number; current: boolean; onSelect: () => void }) {
  const t = useTranslations("vendorCatalog.detail");
  return (
    <li>
      <button
        type="button"
        aria-label={t("showPhoto", { number })}
        aria-pressed={current}
        onClick={onSelect}
        className={cn(
          "relative block size-12 overflow-hidden rounded-control border bg-surface-subtle",
          current ? "border-primary ring-1 ring-primary" : "border-border hover:border-border-strong",
        )}
      >
        <ProductImage src={url} alt="" sizes="48px" />
      </button>
    </li>
  );
}

function VariantRow({ variant }: { variant: ProductVariant }) {
  const t = useTranslations("vendorCatalog.detail");
  const locale = useLocale();
  const options = Object.entries(variant.options);
  // A variant taken off sale has no stock to report as missing.
  const soldOut = variant.isActive && variant.stock <= 0;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5 @lg:grid-cols-[minmax(0,1fr)_8rem_7rem]">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-body font-medium text-foreground">
          <span className="break-words">{variant.title ?? options.map(([, value]) => value).join(" / ")}</span>
          {!variant.isActive && <Badge tone="neutral">{t("variantInactive")}</Badge>}
        </p>
        {variant.sku && <p className="text-meta break-all text-foreground-muted">{variant.sku}</p>}
      </div>
      <p className="row-span-2 text-right text-body @lg:row-span-1">
        {variant.priceFrancs !== null && <Money francs={variant.priceFrancs} className="font-medium text-foreground" />}
        <span className="mt-0.5 block text-meta text-foreground-muted tabular-nums @lg:hidden">
          {soldOut ? <StatusBadge domain="stock" code="out_of_stock" /> : t("inStock", { stock: formatUnits(variant.stock, locale) })}
        </span>
      </p>
      <p className="hidden text-right text-body text-foreground tabular-nums @lg:block">
        {soldOut ? (
          <StatusBadge domain="stock" code="out_of_stock" />
        ) : (
          <>
            {t.rich("inStockRich", { stock: formatUnits(variant.stock, locale), muted: (chunks) => <span className="text-foreground-muted">{chunks}</span> })}
          </>
        )}
      </p>
    </li>
  );
}
