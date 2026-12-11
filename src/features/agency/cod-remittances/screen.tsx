"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Banknote, CheckCircle2, MessageSquareWarning, MoreHorizontal } from "@/components/icons";
import {
  Alert,
  Button,
  ConfirmDialog,
  DataTable,
  Dialog,
  DialogClose,
  DialogContent,
  DropdownMenu,
  DropdownMenuItem,
  FormField,
  IconButton,
  Money,
  PageHeader,
  Stat,
  StatusBadge,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  codRemittanceStatus,
  type DataTableColumn,
} from "@/design-system";
import { AgencyPage } from "../components/page";
import { useCouriers } from "../couriers/hooks";
import { describeAgencyFailure } from "../errors";
import { formatCount, formatDay, formatDayTime } from "../format";
import { useOneAtATime } from "../single-flight";
import { COD_REMITTANCE_PAGE_SIZE } from "./api";
import { COD_REMITTANCE_STATUSES, type CodRemittance } from "./contract";
import { useCodRemittanceAction, useCodRemittances } from "./hooks";

// ============================================================
// `/agency/cod-remittances`: the cash on delivery the agency's
// couriers handed over. The agency confirms what it received, or
// disputes it; Feredia settles it afterwards — the agency only
// follows that last step.
// ============================================================

const DISPUTE_FORM = "cod-remittance-dispute-form";

type Translate = ReturnType<typeof useTranslations<"agency.cod">>;

function remittanceLabel(remittance: Pick<CodRemittance, "reference">, t: Translate): string {
  return remittance.reference ?? t("noReference");
}

/** « 1 déc. – 3 déc. », a single day, or a dash. */
function periodLabel(remittance: Pick<CodRemittance, "periodStart" | "periodEnd">, locale: string): string {
  const { periodStart, periodEnd } = remittance;
  if (!periodStart && !periodEnd) return "—";
  if (!periodEnd || periodStart === periodEnd) return formatDay(periodStart ?? periodEnd, undefined, locale);
  if (!periodStart) return formatDay(periodEnd, undefined, locale);
  return `${formatDay(periodStart, undefined, locale)} – ${formatDay(periodEnd, undefined, locale)}`;
}

/** The reason of a dispute. Lives inside its dialog: reopened, it starts empty. */
function DisputeForm({ onSubmit }: { onSubmit: (reason: string) => void }) {
  const t = useTranslations("agency.cod.dispute");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      id={DISPUTE_FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const text = reason.trim();
        if (text === "") setError(t("required"));
        else onSubmit(text);
      }}
    >
      <FormField label={t("reason")} required error={error}>
        <Textarea
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setError(null);
          }}
          placeholder={t("placeholder")}
        />
      </FormField>
    </form>
  );
}

export function AgencyCodRemittancesScreen() {
  const t = useTranslations("agency.cod");
  const locale = useLocale();
  const label = (remittance: Pick<CodRemittance, "reference">) => remittanceLabel(remittance, t);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const query = useCodRemittances({ status, page });
  const action = useCodRemittanceAction();
  const [toVerify, setToVerify] = useState<CodRemittance | null>(null);
  const [toDispute, setToDispute] = useState<CodRemittance | null>(null);

  // The remittances name the courier by his user id: his name comes from the agency's own list.
  const couriers = useCouriers({ page: 1, pageSize: 50, sort: "name", direction: "asc" });
  const courierNames = useMemo(() => new Map((couriers.data?.rows ?? []).map((courier) => [courier.userId, courier.name])), [couriers.data]);
  const courierOf = (remittance: CodRemittance) =>
    remittance.courierName || (remittance.courierUserId && courierNames.get(remittance.courierUserId)) || t("courierFallback");

  const data = query.data;

  /** Runs an action, reports it, and rethrows on a refusal so that its dialog stays open. */
  const run = useOneAtATime(async (request: Parameters<typeof action.mutateAsync>[0], done: string) => {
    try {
      await action.mutateAsync(request);
      toast.success(done);
    } catch (error) {
      toast.error(describeAgencyFailure(error, locale).message);
      throw error;
    }
  });

  const columns: DataTableColumn<CodRemittance>[] = [
    {
      id: "reference",
      header: t("columns.reference"),
      mobile: "title",
      cell: (remittance) => <span className="font-semibold whitespace-nowrap text-foreground tabular-nums">{label(remittance)}</span>,
    },
    { id: "courier", header: t("columns.courier"), mobile: "subtitle", cell: (remittance) => <span className="truncate text-foreground">{courierOf(remittance)}</span> },
    { id: "status", header: t("columns.status"), mobile: "badge", cell: (remittance) => <StatusBadge domain="codRemittance" code={remittance.status} /> },
    { id: "amount", header: t("columns.amount"), numeric: true, cell: (remittance) => <Money equivalent={false} francs={remittance.amountFrancs} className="font-semibold" /> },
    {
      id: "items",
      header: t("columns.items"),
      numeric: true,
      cell: (remittance) => t("orders", { count: remittance.itemsCount, formatted: formatCount(remittance.itemsCount, locale) }),
    },
    { id: "period", header: t("columns.period"), cell: (remittance) => <span className="whitespace-nowrap tabular-nums">{periodLabel(remittance, locale)}</span> },
    {
      id: "settled",
      header: t("columns.settled"),
      mobile: "detail",
      cell: (remittance) => (remittance.settledAt ? <span className="whitespace-nowrap tabular-nums">{formatDayTime(remittance.settledAt, undefined, locale)}</span> : <span className="text-foreground-muted">—</span>),
    },
  ];

  const tabs = [{ value: "", label: t("tabs.all") }, ...COD_REMITTANCE_STATUSES.map((code) => ({ value: code, label: codRemittanceStatus.resolve(code).label }))];

  return (
    <AgencyPage>
      <PageHeader
        title={t("title")}
        description={t("description")}
        hideDescriptionOnPhone
      />

      <div className="grid gap-3 md:grid-cols-3">
        <Stat
          label={t("outstanding")}
          icon={Banknote}
          loading={query.isLoading}
          value={data ? <Money equivalent={false} francs={data.outstandingFrancs} /> : "—"}
          hint={t("outstandingHint")}
        />
      </div>

      <Alert tone="info" title={t("roles.title")}>
        {t("roles.body")}
      </Alert>

      <Tabs
        value={status || "all"}
        onValueChange={(value) => {
          setStatus(value === "all" ? "" : value);
          setPage(1);
        }}
      >
        <TabsList label={t("tabs.label")} variant="pills">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value || "all"} value={tab.value || "all"}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <DataTable
        caption={t("caption")}
        columns={columns}
        rows={data?.rows ?? []}
        getRowId={(remittance) => remittance.id}
        state={query.isLoading ? "loading" : query.isError && !data ? "error" : "ready"}
        refreshing={query.isFetching && !query.isLoading}
        error={{ title: t("loadFailed"), description: describeAgencyFailure(query.error, locale).message, onRetry: () => query.refetch(), retrying: query.isFetching }}
        empty={{
          icon: Banknote,
          title: status ? t("empty.filteredTitle") : t("empty.title"),
          description: status ? t("empty.filteredDescription") : t("empty.description"),
        }}
        rowActionsLabel={t("columns.actions")}
        mobileRowActions="footer"
        rowActions={(remittance) =>
          remittance.canVerify || remittance.canDispute ? (
            <span className="flex items-center justify-end gap-1">
              {remittance.canVerify && (
                <Button variant="outline" size="compact" icon={CheckCircle2} onClick={() => setToVerify(remittance)} disabled={action.isPending}>
                  {t("verify.action")}
                </Button>
              )}
              {remittance.canDispute && (
                <DropdownMenu trigger={<IconButton icon={MoreHorizontal} label={t("moreActions", { reference: label(remittance) })} className="flex-none!" />}>
                  <DropdownMenuItem icon={MessageSquareWarning} tone="danger" onSelect={() => setToDispute(remittance)}>
                    {t("dispute.menu")}
                  </DropdownMenuItem>
                </DropdownMenu>
              )}
            </span>
          ) : null
        }
        pagination={
          data && data.total > COD_REMITTANCE_PAGE_SIZE
            ? { page: data.page, pageSize: data.pageSize, total: data.total, onPageChange: setPage, disabled: query.isFetching, itemLabel: t("itemLabel") }
            : undefined
        }
      />

      <ConfirmDialog
        open={toVerify !== null}
        onOpenChange={(open) => !open && setToVerify(null)}
        title={t("verify.title", { reference: toVerify ? label(toVerify) : "" })}
        description={
          toVerify
            ? t("verify.description", { courier: courierOf(toVerify), count: toVerify.itemsCount, formatted: formatCount(toVerify.itemsCount, locale) })
            : ""
        }
        confirmLabel={t("verify.action")}
        confirmIcon={CheckCircle2}
        onConfirm={() =>
          toVerify ? run({ type: "verify", id: toVerify.id }, t("verify.done", { reference: label(toVerify) })).then(() => setToVerify(null)) : undefined
        }
      />

      <Dialog open={toDispute !== null} onOpenChange={(open) => !open && !action.isPending && setToDispute(null)}>
        <DialogContent
          size="sm"
          title={t("dispute.title", { reference: toDispute ? label(toDispute) : "" })}
          description={t("dispute.description")}
          footer={
            <>
              <DialogClose asChild>
                <Button disabled={action.isPending}>{t("dispute.cancel")}</Button>
              </DialogClose>
              <Button type="submit" form={DISPUTE_FORM} variant="destructive" icon={MessageSquareWarning} loading={action.isPending}>
                {t("dispute.submit")}
              </Button>
            </>
          }
        >
          {toDispute && (
            <DisputeForm
              onSubmit={(reason) =>
                run({ type: "dispute", id: toDispute.id, reason }, t("dispute.done", { reference: label(toDispute) })).then(
                  () => setToDispute(null),
                  () => undefined,
                )
              }
            />
          )}
        </DialogContent>
      </Dialog>
    </AgencyPage>
  );
}
