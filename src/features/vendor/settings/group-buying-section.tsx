"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Boxes, Package, PowerOff, Share2, ShoppingBag, Store, Tags, TrendingDown, Users } from "@/components/icons";
import { Alert, Button, ConfirmDialog, EmptyState, ErrorState, Skeleton } from "@/design-system";
import { SettingsGroup, SettingsPanel, ToggleRow, describeSettingsFailure, describeSettingsLoadFailure } from "@/features/settings";
import { GROUP_BUYS, PRODUCTS } from "@/features/vendor/group-buys/components/bits";
import type { StoreGroupBuying, StoreOptionChange } from "@/features/vendor/group-buys/contract";
import { useGroupBuyingSettings, useSaveStoreGroupBuying } from "@/features/vendor/group-buys/hooks";

// "Achat groupé": the option of each store the seller owns. A switch applies
// at once, through the server; nothing shows as changed before it answered.
// Turning it off stops the groups still open on the store's products, at no
// cost for the buyers, so it is asked first.

// Title and text: `vendor.settings.groupBuying.steps.<key>`.
const STEPS = [
  { key: "launch", icon: Share2 },
  { key: "price", icon: TrendingDown },
  { key: "order", icon: ShoppingBag },
] as const;

export function GroupBuyingSection() {
  const t = useTranslations("vendor.settings.groupBuying");
  const settings = useGroupBuyingSettings();

  return (
    <SettingsPanel
      primary
      title={t("title")}
      description={t("description")}
      action={
        <Button asChild variant="secondary" size="compact" icon={Users}>
          <Link href={GROUP_BUYS}>{t("viewGroups")}</Link>
        </Button>
      }
    >
      {settings.isPending ? (
        <>
          <span className="sr-only" role="status">
            {t("loading")}
          </span>
          <Skeleton className="h-56 w-full rounded-panel" />
        </>
      ) : settings.isError ? (
        <ErrorState title={t("unavailable")} description={describeSettingsLoadFailure(settings.error)} onRetry={() => void settings.refetch()} retrying={settings.isFetching} />
      ) : settings.data.stores.length === 0 ? (
        <EmptyState icon={Store} title={t("noStoreTitle")} description={t("noStoreDescription")} />
      ) : (
        settings.data.stores.map((store) => <StoreOptions key={store.id} store={store} />)
      )}

      <SettingsGroup title={t("howTitle")}>
        <ol className="grid gap-3 md:grid-cols-3">
          {STEPS.map(({ key, icon: Icon }) => (
            <li key={key} className="flex gap-3 rounded-panel border border-border p-3 md:flex-col">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-foreground-muted">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-body font-medium text-foreground">{t(`steps.${key}.title`)}</span>
                <span className="block text-meta text-foreground-muted">{t(`steps.${key}.text`)}</span>
              </span>
            </li>
          ))}
        </ol>
      </SettingsGroup>
    </SettingsPanel>
  );
}

function StoreOptions({ store }: { store: StoreGroupBuying }) {
  const t = useTranslations("vendor.settings.groupBuying");
  const save = useSaveStoreGroupBuying();
  // `isPending` disables the switches on the next render: a second tap that lands before it must not send twice.
  const lock = useRef(false);
  const [confirmingOff, setConfirmingOff] = useState(false);
  const headingId = useId();

  /** Sends the change; says what the server answered, or why it refused. Rejects on failure. */
  const apply = async (change: Omit<StoreOptionChange, "storeId">, said: (message: string | null) => string) => {
    if (lock.current) return;
    lock.current = true;
    try {
      const saved = await save.mutateAsync({ storeId: store.id, ...change });
      toast.success(said(saved.message));
    } catch (error) {
      toast.error(describeSettingsFailure(error).message);
      throw error;
    } finally {
      lock.current = false;
    }
  };

  const switchOn = () => void apply({ enabled: true, sharedMoq: store.sharedMoq }, (message) => message ?? t("enabled")).catch(() => undefined);

  // The server's sentence speaks of the main option: this one says what changed.
  const switchSharedMoq = (next: boolean) =>
    void apply({ enabled: store.enabled, sharedMoq: next }, () => (next ? t("sharedOn") : t("sharedOff"))).catch(() => undefined);

  const count = store.productsWithTiers;

  return (
    <div role="group" aria-labelledby={headingId} className="min-w-0 rounded-panel border border-border">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Store className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
        <h3 id={headingId} className="min-w-0 flex-1 truncate text-label font-semibold text-foreground">
          {store.name}
        </h3>
      </div>

      <div className="divide-y divide-border px-4">
        <ToggleRow
          icon={Users}
          title={t("allowTitle")}
          description={t("allowDescription")}
          checked={store.enabled}
          onCheckedChange={(next) => (next ? switchOn() : setConfirmingOff(true))}
          disabled={save.isPending}
        />
        <ToggleRow
          icon={Boxes}
          title={t("sharedTitle")}
          description={t("sharedDescription")}
          checked={store.sharedMoq}
          onCheckedChange={switchSharedMoq}
          disabled={save.isPending}
          lockedNote={store.enabled ? undefined : t("sharedLocked")}
        />
      </div>

      <div className="border-t border-border px-4 py-3">
        {count > 0 ? (
          <p className="flex items-start gap-2 text-body text-foreground">
            <Tags className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
            <span>
              {t("products", { count })}
            </span>
          </p>
        ) : (
          <Alert
            tone="info"
            title={t("noTiersTitle")}
            actions={
              <Button asChild size="compact" icon={Package}>
                <Link href={PRODUCTS}>{t("viewProducts")}</Link>
              </Button>
            }
          >
            {t("noTiersBody")}
          </Alert>
        )}
      </div>

      <ConfirmDialog
        open={confirmingOff}
        onOpenChange={setConfirmingOff}
        title={t("confirmTitle")}
        description={t("confirmDescription", { store: store.name })}
        confirmLabel={t("confirmLabel")}
        confirmIcon={PowerOff}
        tone="danger"
        onConfirm={() => apply({ enabled: false, sharedMoq: store.sharedMoq }, (message) => message ?? t("disabled"))}
      />
    </div>
  );
}
