"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Download, FileText, Info, Pencil, Plus, Star } from "@/components/icons";
import { Alert, Badge, Button, DataTable, EmptyState, ErrorState, Input, FormField, Skeleton, StatusBadge, formatMoneyFromCents, formatMoneyFromFrancs, asFrancs, type DataTableColumn } from "@/design-system";
import { formatDate } from "@/i18n/format";
import { MethodIdentity } from "@/features/finance/components/bits";
import { useFinanceScope, useMethods, useSummary } from "@/features/finance/hooks";
import { FINANCE_SPACES, financePaths } from "@/features/finance/spaces";
import { ReadOnlyValue, SettingsGroup, SettingsPanel, describeSettingsFailure } from "@/features/settings";
import { downloadInvoice, type VendorInvoice } from "./api";
import { useRecentInvoices } from "./hooks";

// "Paiements & Facturation", frame 2 of the V9 mock-up.
//
// - The withdrawal methods are those of the wallet (V5): read here, changed
//   on the wallet's own screen, never a second list.
// - Withdrawals are asked by the seller and checked by SUGU: there is no
//   frequency nor automatic transfer to set, and the screen says so instead
//   of offering switches that nothing would apply. The minimum is SUGU's.
// - The invoices are those the shop issued for its orders, the real
//   documents, downloaded through the portal.

const INVOICE_STATUSES = ["draft", "issued", "paid", "partially_paid", "void", "cancelled"] as const;
type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

const INVOICE_TONE: Record<string, "success" | "warning" | "info" | "neutral"> = {
  paid: "success",
  partially_paid: "warning",
  issued: "info",
  draft: "neutral",
};

export function PaymentsSection() {
  const t = useTranslations("vendor.settings.payments");
  // The API's label is in French: the status code is translated here, the label kept for an unknown code.
  const invoiceStatusLabel = (status: string, label: string | null | undefined) =>
    INVOICE_STATUSES.includes(status as InvoiceStatus) ? t(`invoiceStatus.${status as InvoiceStatus}`) : (label ?? status);
  const locale = useLocale();
  const scope = useFinanceScope("vendor");
  const methods = useMethods(scope);
  const summary = useSummary(scope);
  const invoices = useRecentInvoices();
  const paths = financePaths(FINANCE_SPACES.vendor);

  const columns: DataTableColumn<VendorInvoice>[] = [
    { id: "number", header: t("columns.number"), mobile: "title", cell: (row) => <span className="font-medium whitespace-nowrap text-foreground tabular-nums">{row.invoice_number}</span> },
    { id: "date", header: t("columns.date"), mobile: "subtitle", cell: (row) => <span className="whitespace-nowrap tabular-nums">{formatDate(row.issued_at ?? row.created_at, { locale })}</span> },
    { id: "order", header: t("columns.order"), mobile: "field", cell: (row) => <span className="whitespace-nowrap tabular-nums">{row.order_number ?? "—"}</span> },
    { id: "amount", header: t("columns.amount"), numeric: true, mobile: "field", cell: (row) => formatMoneyFromFrancs(asFrancs(row.total_amount)) },
    { id: "status", header: t("columns.status"), mobile: "badge", cell: (row) => <Badge tone={INVOICE_TONE[row.status] ?? "neutral"}>{invoiceStatusLabel(row.status, row.status_label)}</Badge> },
    {
      id: "action",
      header: t("columns.action"),
      mobile: "field",
      cell: (row) => (
        <Button
          variant="quiet"
          size="compact"
          icon={Download}
          onClick={async () => {
            try {
              await downloadInvoice(row);
            } catch (error) {
              toast.error(describeSettingsFailure(error, { server: t("downloadFailed") }).message);
            }
          }}
        >
          {t("download")}
        </Button>
      ),
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <SettingsPanel title={t("methodsTitle")} description={t("methodsDescription")}>
        {methods.isPending ? (
          <Skeleton className="h-[4.5rem] w-full rounded-panel" />
        ) : methods.isError ? (
          <ErrorState title={t("methodsUnavailable")} description={describeSettingsFailure(methods.error).message} onRetry={() => methods.refetch()} retrying={methods.isFetching} />
        ) : (
          <div className="flex flex-col gap-3">
            {methods.data.map((method) => (
              <div key={method.id} className="flex flex-wrap items-center gap-3 rounded-panel border border-border p-3">
                <MethodIdentity method={method}>
                  {method.isDefault && (
                    <Badge tone="success" icon={Star}>
                      {t("primary")}
                    </Badge>
                  )}
                  {method.state !== "verified" && <StatusBadge domain="payoutMethod" code={method.state} />}
                </MethodIdentity>
                <Button asChild variant="secondary" size="compact" icon={Pencil} className="w-full sm:w-auto">
                  <Link href={paths.methods}>{t("edit")}</Link>
                </Button>
              </div>
            ))}
            <Link
              href={`${paths.methods}?ajouter=1`}
              className="flex min-h-touch items-center justify-center gap-2 rounded-panel border border-dashed border-border-strong text-label text-primary hover:bg-brand-subtle"
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("addMethod")}
            </Link>
          </div>
        )}
      </SettingsPanel>

      <SettingsPanel title={t("payoutTitle")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("frequency")} hint={t("frequencyHint")}>
            <ReadOnlyValue value={t("onDemand")} locked />
          </FormField>
          <FormField label={t("minimum")} hint={t("minimumHint")}>
            {summary.isPending ? (
              <Skeleton className="h-control w-full" />
            ) : summary.data ? (
              <Input value={formatMoneyFromCents(summary.data.limits.min, { currency: false })} readOnly suffix="FCFA" className="bg-surface-subtle tabular-nums" />
            ) : (
              <ReadOnlyValue value={null} placeholder={t("minimumUnavailable")} />
            )}
          </FormField>
        </div>
        <Alert tone="info" title={t("onDemandTitle")}>
          {t.rich("onDemandBody", {
            link: (chunks) => (
              <Link href={paths.withdraw} className="font-medium underline underline-offset-2">
                {chunks}
              </Link>
            ),
          })}
        </Alert>
      </SettingsPanel>

      <SettingsPanel title={t("invoicesTitle")} description={t("invoicesDescription")}>
        {invoices.isPending ? (
          <Skeleton className="h-40 w-full rounded-panel" />
        ) : invoices.isError ? (
          <ErrorState title={t("invoicesUnavailable")} description={describeSettingsFailure(invoices.error).message} onRetry={() => invoices.refetch()} retrying={invoices.isFetching} />
        ) : invoices.data.invoices.length === 0 ? (
          <EmptyState icon={FileText} title={t("noInvoices")} description={t("noInvoicesDescription")} />
        ) : (
          <SettingsGroup title={t("shownOf", { shown: invoices.data.invoices.length, total: invoices.data.total })} className="gap-3">
            <DataTable columns={columns} rows={invoices.data.invoices} getRowId={(row) => row.id} caption={t("caption")} empty={{ title: t("noInvoices"), icon: FileText }} />
            <p className="flex items-center gap-1.5 text-meta text-foreground-muted">
              <Info className="size-3.5" aria-hidden="true" />
              {t("invoicesHint")}
            </p>
          </SettingsGroup>
        )}
      </SettingsPanel>
    </div>
  );
}
