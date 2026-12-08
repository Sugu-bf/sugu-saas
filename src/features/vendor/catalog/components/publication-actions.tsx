"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Archive, ArchiveRestore, EyeOff, Globe, PencilLine, type LucideIcon } from "lucide-react";
import { ConfirmDialog } from "@/design-system";
import type { ProductListItem, PublicationAction } from "../contract";
import { useDescribeCatalogFailure } from "../errors";
import { useChangeProductStatus } from "../hooks";
import type { CatalogT } from "../i18n";

// ============================================================
// What the seller decides alone about publication (ProductStatus::
// sellerTransitions): offline and back online, back to draft, archived.
// The server lists the changes each product allows (`sellerActions`);
// this module only words them, asks for confirmation, and reports.
// ============================================================

type Product = Pick<ProductListItem, "id" | "name" | "status" | "publicationActions">;

interface Wording {
  label: string;
  icon: LucideIcon;
  title: string;
  description: string;
  confirmLabel: string;
  done: string;
  tone: "default" | "danger";
}

type WordingKey = "unpublished" | "published" | "archived" | "restore" | "withdraw" | "backToDraft";

const ICONS: Record<WordingKey, LucideIcon> = {
  unpublished: EyeOff,
  published: Globe,
  archived: Archive,
  restore: ArchiveRestore,
  withdraw: PencilLine,
  backToDraft: PencilLine,
};

/** Which wording an action takes: back to draft is said in the words of where the product is. */
function wordingKey(status: string, action: PublicationAction): WordingKey {
  if (action !== "draft") return action;
  if (status === "archived") return "restore";
  if (status === "submitted") return "withdraw";
  return "backToDraft";
}

export function publicationWording(product: Pick<Product, "name" | "status">, action: PublicationAction, t: CatalogT): Wording {
  const key = wordingKey(product.status, action);
  const name = product.name;
  return {
    label: t(`publication.${key}.label`),
    icon: ICONS[key],
    title: t(`publication.${key}.title`, { name }),
    description: t(`publication.${key}.description`),
    confirmLabel: t(`publication.${key}.confirm`),
    done: t(`publication.${key}.done`, { name }),
    tone: "default",
  };
}

/**
 * The publication changes of a product as menu entries, and the dialog that
 * confirms the one chosen. Render `dialog` once in the screen.
 */
export function usePublicationActions() {
  const t = useTranslations("vendorCatalog");
  const describeFailure = useDescribeCatalogFailure();
  const change = useChangeProductStatus();
  const [pending, setPending] = useState<{ product: Product; action: PublicationAction } | null>(null);
  // Kept while the dialog closes, so its text does not empty itself.
  const [shown, setShown] = useState<{ product: Product; action: PublicationAction } | null>(null);

  function ask(product: Product, action: PublicationAction) {
    setPending({ product, action });
    setShown({ product, action });
  }

  function entries(product: Product) {
    return product.publicationActions.map((action) => {
      const wording = publicationWording(product, action, t);
      return { action, label: wording.label, icon: wording.icon, onSelect: () => ask(product, action) };
    });
  }

  async function confirm() {
    if (!pending) return;
    const { product, action } = pending;
    try {
      await change.mutateAsync({ id: product.id, status: action });
      toast.success(publicationWording(product, action, t).done);
    } catch (error) {
      // The server says why (a suspended product, a status that moved meanwhile).
      toast.error(describeFailure(error).message);
      throw error;
    }
  }

  const wording = shown ? publicationWording(shown.product, shown.action, t) : null;
  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      onOpenChange={(open) => !open && setPending(null)}
      title={wording?.title ?? ""}
      description={wording?.description ?? ""}
      confirmLabel={wording?.confirmLabel ?? ""}
      confirmIcon={wording?.icon}
      tone={wording?.tone ?? "default"}
      onConfirm={confirm}
    />
  );

  return { entries, ask, dialog, isPending: change.isPending };
}
