"use client";

import { useId, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Alert, Button, Dialog, DialogClose, DialogContent, FormField, Input, Select } from "@/design-system";
import type { InventoryRow } from "../contract";
import { useDescribeCatalogFailure } from "../errors";
import { useAdjustStock } from "../hooks";
import {
  ADJUSTMENT_REASONS,
  adjustableVariants,
  checkAdjustment,
  variantLabel,
  type StockOperation,
} from "../stock";
import { formatUnits } from "./product-bits";

const OPERATIONS: StockOperation[] = ["add", "remove"];

/**
 * Adds or removes units from the stock of one variant. The stock shown
 * afterwards is the one the server answers: nothing is updated optimistically.
 */
export function StockAdjustDialog({ row, onClose }: { row: InventoryRow | null; onClose: () => void }) {
  return (
    <Dialog open={row !== null} onOpenChange={(open) => !open && onClose()}>
      {/* Keyed by product: the form starts clean for each one. */}
      {row && <StockAdjustForm key={row.id} row={row} onClose={onClose} />}
    </Dialog>
  );
}

function StockAdjustForm({ row, onClose }: { row: InventoryRow; onClose: () => void }) {
  const t = useTranslations("vendorCatalog");
  const locale = useLocale();
  const describeFailure = useDescribeCatalogFailure();
  const formId = useId();
  const adjust = useAdjustStock();
  const variants = adjustableVariants(row);

  const [variantId, setVariantId] = useState(variants[0]?.id ?? "");
  const [operation, setOperation] = useState<StockOperation>("add");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // Older backend: no variant list. The product is adjusted as a whole and
  // the server picks its default variant.
  const variant = variants.find((candidate) => candidate.id === variantId) ?? null;
  const currentStock = variant ? variant.stock : row.stock;
  const check = checkAdjustment({ operation, quantity, currentStock }, t);
  const reasons = ADJUSTMENT_REASONS.filter((option) => option.operation === operation);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setFailure(null);
    if (check.delta === null || adjust.isPending) return;

    try {
      const result = await adjust.mutateAsync({
        productId: row.id,
        variantId: variant?.id,
        quantity: check.delta,
        reason: reason || undefined,
      });
      toast.success(result ? t("stock.adjust.updated", { count: result.stock }) : t("stock.adjust.updatedNoCount"));
      onClose();
    } catch (error) {
      setFailure(describeFailure(error).message);
    }
  }

  return (
    <DialogContent
      title={t("stock.adjust.title")}
      description={row.name}
      footer={
        <>
          <DialogClose asChild>
            <Button disabled={adjust.isPending}>{t("stock.adjust.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form={formId} variant="primary" loading={adjust.isPending}>
            {t("stock.adjust.save")}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4">
        {failure && (
          <Alert tone="danger" title={t("stock.adjust.failed")}>
            {failure}
          </Alert>
        )}

        {variants.length > 1 && (
          <FormField label={t("stock.adjust.variant")} required>
            <Select
              value={variantId}
              onChange={(event) => setVariantId(event.target.value)}
              options={variants.map((candidate) => ({
                value: candidate.id,
                label: t(candidate.isActive ? "stock.adjust.variantOption" : "stock.adjust.variantOptionInactive", {
                  label: variantLabel(candidate, t),
                  stock: formatUnits(candidate.stock, locale),
                }),
              }))}
            />
          </FormField>
        )}

        <FormField label={t("stock.adjust.operation")} required>
          <Select
            value={operation}
            onChange={(event) => {
              setOperation(event.target.value as StockOperation);
              setReason("");
            }}
            options={OPERATIONS.map((value) => ({ value, label: t(`stock.adjust.${value}`) }))}
          />
        </FormField>

        <FormField
          label={t("stock.adjust.quantity")}
          required
          hint={t("stock.adjust.currentStock", { stock: formatUnits(currentStock, locale) })}
          error={submitted ? check.error : null}
        >
          <Input
            inputMode="numeric"
            autoComplete="off"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            suffix={t("stock.adjust.units")}
          />
        </FormField>

        <FormField label={t("stock.adjust.reason")}>
          <Select
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t("stock.adjust.noReason")}
            options={reasons.map((option) => ({ value: option.value, label: t(`stock.reasons.${option.label}`) }))}
          />
        </FormField>

        <p className="text-body text-foreground-muted" aria-live="polite">
          {check.resultingStock === null ? t("stock.adjust.previewEmpty") : t("stock.adjust.preview", { count: check.resultingStock })}
        </p>
      </form>
    </DialogContent>
  );
}
