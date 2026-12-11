"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Package, Search } from "@/components/icons";
import { toast } from "sonner";
import { Button, ConfirmDialog, Dialog, DialogContent, EmptyState, ErrorState, FormField, Input, Select, Skeleton, Textarea, useFormatFrancs } from "@/design-system";
import { REPORT_REASONS, type MessagingScope } from "../api";
import type { Conversation, Message } from "../contract";
import { describeMessagingFailure, useConversationAction, useReportMessage, useShareableProducts } from "../hooks";

// ============================================================
// What a seller or a courier decides about a conversation: share a
// product, report a message, close, block. Each one is said to have
// happened only once the server has answered.
// ============================================================

export function ShareProductDialog({
  open,
  onOpenChange,
  conversationId,
  onShare,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversationId: string;
  onShare: (product: { id: string; name: string }) => void;
}) {
  const t = useTranslations("messaging");
  const formatMoneyFromFrancs = useFormatFrancs();
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  // One card per opening of the dialog: a second click before it closes shares nothing more.
  const shared = useRef(false);
  useEffect(() => {
    if (open) shared.current = false;
  }, [open]);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const products = useShareableProducts(conversationId, search, open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("share.title")} description={t("share.description")}>
        <div className="space-y-3 p-4">
          <Input
            type="search"
            leadingIcon={Search}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={t("share.searchPlaceholder")}
            aria-label={t("share.searchLabel")}
            maxLength={80}
          />

          <div className="max-h-80 min-h-40 overflow-y-auto">
            {products.isLoading ? (
              <ul aria-busy="true" aria-label={t("share.loading")} className="space-y-2">
                {Array.from({ length: 4 }, (_, index) => (
                  <li key={index}>
                    <Skeleton className="h-14 w-full" />
                  </li>
                ))}
              </ul>
            ) : products.isError ? (
              <ErrorState title={t("share.loadError")} onRetry={() => void products.refetch()} retrying={products.isRefetching} />
            ) : (products.data ?? []).length === 0 ? (
              <EmptyState icon={Package} title={search ? t("share.noMatch") : t("share.noProducts")} description={search ? t("share.noMatchHint") : t("share.noProductsHint")} />
            ) : (
              <ul className="divide-y divide-border">
                {(products.data ?? []).map((product) => (
                  <li key={product.id} className="flex items-center gap-3 py-2">
                    <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-control bg-surface-subtle text-foreground-subtle">
                      {product.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a public product picture of the catalogue, at thumbnail size.
                        <img src={product.thumbnail} alt="" loading="lazy" className="size-full object-cover" />
                      ) : (
                        <Package className="size-5" aria-hidden="true" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-label text-foreground">{product.name}</span>
                      <span className="block text-meta text-foreground-muted tabular-nums">
                        {formatMoneyFromFrancs(product.price)}
                        {!product.inStock && ` · ${t("product.outOfStock")}`}
                      </span>
                    </span>
                    <Button
                      size="compact"
                      variant="outline"
                      aria-label={t("share.shareLabel", { name: product.name })}
                      onClick={() => {
                        if (shared.current) return;
                        shared.current = true;
                        onShare({ id: product.id, name: product.name });
                        onOpenChange(false);
                      }}
                    >
                      {t("share.share")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ReportDialog({ scope, conversationId, message, onClose }: { scope: MessagingScope; conversationId: string; message: Message | null; onClose: () => void }) {
  const t = useTranslations("messaging");
  const locale = useLocale();
  const report = useReportMessage(scope, conversationId);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setReason("");
    setNote("");
    setError(null);
    onClose();
  };

  const reporting = useRef(false);
  const submit = () => {
    if (!message || reporting.current) return;
    if (!reason) {
      setError(t("report.chooseReason"));
      return;
    }
    setError(null);
    reporting.current = true;
    report.mutate(
      { messageId: message.id, reason, note },
      {
        onSuccess: () => {
          toast.success(t("report.success"));
          close();
        },
        onError: (failure) => setError(describeMessagingFailure(failure, locale).message),
        onSettled: () => {
          reporting.current = false;
        },
      },
    );
  };

  return (
    <Dialog open={message !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent
        title={t("report.title")}
        description={t("report.description")}
        footer={
          <>
            <Button onClick={close}>{t("report.cancel")}</Button>
            <Button variant="primary" onClick={submit} loading={report.isPending}>
              {t("report.submit")}
            </Button>
          </>
        }
      >
        <div className="space-y-4 p-4">
          {message && (
            <blockquote className="max-h-24 overflow-y-auto rounded-control border border-border bg-surface-subtle px-3 py-2 text-body text-foreground-muted">
              {message.body || t("preview.attachment")}
            </blockquote>
          )}
          <FormField label={t("report.reason")} required error={error}>
            <Select value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t("report.reasonPlaceholder")}>
              {REPORT_REASONS.map((value) => (
                <option key={value} value={value}>
                  {t(`report.reasons.${value}`)}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={t("report.note")} hint={t("report.noteHint")}>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={3} />
          </FormField>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export type ConversationDecision = "close" | "block" | null;

/** Closing and blocking, each confirmed in plain words. The dialog stays open if the server refuses. */
export function DecisionDialog({
  scope,
  conversation,
  decision,
  onClose,
}: {
  scope: MessagingScope;
  conversation: Conversation;
  decision: ConversationDecision;
  onClose: () => void;
}) {
  const t = useTranslations("messaging");
  const locale = useLocale();
  const action = useConversationAction(scope, conversation.id);
  const blocking = decision === "block";

  return (
    <ConfirmDialog
      open={decision !== null}
      onOpenChange={(open) => !open && onClose()}
      title={blocking ? t("decision.blockTitle") : t("decision.closeTitle")}
      description={
        blocking ? t("decision.blockDescription", { name: conversation.peer.name }) : t("decision.closeDescription")
      }
      confirmLabel={blocking ? t("decision.blockConfirm") : t("decision.closeConfirm")}
      tone={blocking ? "danger" : "default"}
      onConfirm={async () => {
        try {
          await action.mutateAsync(blocking ? { type: "block", reason: null } : { type: "close" });
          toast.success(blocking ? t("decision.blocked") : t("decision.closed"));
        } catch (error) {
          toast.error(describeMessagingFailure(error, locale).message);
          throw error;
        }
      }}
    />
  );
}
