"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Banknote, CheckCircle2, MessageSquareWarning, MoreHorizontal } from "lucide-react";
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

function remittanceLabel(remittance: Pick<CodRemittance, "reference">): string {
  return remittance.reference ?? "Remise sans référence";
}

/** « 1 déc. – 3 déc. », a single day, or a dash. */
function periodLabel(remittance: Pick<CodRemittance, "periodStart" | "periodEnd">): string {
  const { periodStart, periodEnd } = remittance;
  if (!periodStart && !periodEnd) return "—";
  if (!periodEnd || periodStart === periodEnd) return formatDay(periodStart ?? periodEnd);
  if (!periodStart) return formatDay(periodEnd);
  return `${formatDay(periodStart)} – ${formatDay(periodEnd)}`;
}

/** The reason of a dispute. Lives inside its dialog: reopened, it starts empty. */
function DisputeForm({ onSubmit }: { onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      id={DISPUTE_FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const text = reason.trim();
        if (text === "") setError("Indiquez ce qui ne va pas : le motif est transmis à l'équipe Feredia.");
        else onSubmit(text);
      }}
    >
      <FormField label="Motif de la contestation" required error={error}>
        <Textarea
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setError(null);
          }}
          placeholder="Montant remis inférieur au total, espèces non reçues…"
        />
      </FormField>
    </form>
  );
}

export function AgencyCodRemittancesScreen() {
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
    remittance.courierName || (remittance.courierUserId && courierNames.get(remittance.courierUserId)) || "Livreur";

  const data = query.data;

  /** Runs an action, reports it, and rethrows on a refusal so that its dialog stays open. */
  const run = useOneAtATime(async (request: Parameters<typeof action.mutateAsync>[0], done: string) => {
    try {
      await action.mutateAsync(request);
      toast.success(done);
    } catch (error) {
      toast.error(describeAgencyFailure(error).message);
      throw error;
    }
  });

  const columns: DataTableColumn<CodRemittance>[] = [
    {
      id: "reference",
      header: "Référence",
      mobile: "title",
      cell: (remittance) => <span className="font-semibold whitespace-nowrap text-foreground tabular-nums">{remittanceLabel(remittance)}</span>,
    },
    { id: "courier", header: "Livreur", mobile: "subtitle", cell: (remittance) => <span className="truncate text-foreground">{courierOf(remittance)}</span> },
    { id: "status", header: "Statut", mobile: "badge", cell: (remittance) => <StatusBadge domain="codRemittance" code={remittance.status} /> },
    { id: "amount", header: "Montant", numeric: true, cell: (remittance) => <Money francs={remittance.amountFrancs} className="font-semibold" /> },
    {
      id: "items",
      header: "Collectes",
      numeric: true,
      cell: (remittance) => `${formatCount(remittance.itemsCount)} commande${remittance.itemsCount > 1 ? "s" : ""}`,
    },
    { id: "period", header: "Période", cell: (remittance) => <span className="whitespace-nowrap tabular-nums">{periodLabel(remittance)}</span> },
    {
      id: "settled",
      header: "Encaissée le",
      mobile: "detail",
      cell: (remittance) => (remittance.settledAt ? <span className="whitespace-nowrap tabular-nums">{formatDayTime(remittance.settledAt)}</span> : <span className="text-foreground-muted">—</span>),
    },
  ];

  const tabs = [{ value: "", label: "Toutes" }, ...COD_REMITTANCE_STATUSES.map((code) => ({ value: code, label: codRemittanceStatus.resolve(code).label }))];

  return (
    <AgencyPage>
      <PageHeader
        title="Remises COD"
        description="Les espèces encaissées à la livraison que vos livreurs vous remettent. Confirmez chaque remise reçue, ou contestez-la en cas d'écart : Feredia l'encaisse ensuite."
        hideDescriptionOnPhone
      />

      <div className="grid gap-3 md:grid-cols-3">
        <Stat
          label="Espèces non encore encaissées par Feredia"
          icon={Banknote}
          loading={query.isLoading}
          value={data ? <Money francs={data.outstandingFrancs} /> : "—"}
          hint="Remises à vérifier, reçues ou contestées"
        />
      </div>

      <Alert tone="info" title="Qui fait quoi">
        Votre agence confirme la réception des espèces remises par le livreur, ou conteste la remise. L&apos;encaissement final est fait par l&apos;équipe Feredia :
        il rend les commandes couvertes réglables.
      </Alert>

      <Tabs
        value={status || "all"}
        onValueChange={(value) => {
          setStatus(value === "all" ? "" : value);
          setPage(1);
        }}
      >
        <TabsList label="Remises par statut" variant="pills">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value || "all"} value={tab.value || "all"}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <DataTable
        caption="Remises COD des livreurs"
        columns={columns}
        rows={data?.rows ?? []}
        getRowId={(remittance) => remittance.id}
        state={query.isLoading ? "loading" : query.isError && !data ? "error" : "ready"}
        refreshing={query.isFetching && !query.isLoading}
        error={{ title: "Les remises n'ont pas pu être chargées", description: describeAgencyFailure(query.error).message, onRetry: () => query.refetch(), retrying: query.isFetching }}
        empty={{
          icon: Banknote,
          title: status ? "Aucune remise avec ce statut" : "Aucune remise pour le moment",
          description: status ? "Choisissez un autre statut." : "Les espèces que vos livreurs encaissent à la livraison apparaîtront ici.",
        }}
        rowActionsLabel="Actions"
        mobileRowActions="footer"
        rowActions={(remittance) =>
          remittance.canVerify || remittance.canDispute ? (
            <span className="flex items-center justify-end gap-1">
              {remittance.canVerify && (
                <Button variant="outline" size="compact" icon={CheckCircle2} onClick={() => setToVerify(remittance)} disabled={action.isPending}>
                  Confirmer la réception
                </Button>
              )}
              {remittance.canDispute && (
                <DropdownMenu trigger={<IconButton icon={MoreHorizontal} label={`Autres actions pour la remise ${remittanceLabel(remittance)}`} className="flex-none!" />}>
                  <DropdownMenuItem icon={MessageSquareWarning} tone="danger" onSelect={() => setToDispute(remittance)}>
                    Contester
                  </DropdownMenuItem>
                </DropdownMenu>
              )}
            </span>
          ) : null
        }
        pagination={
          data && data.total > COD_REMITTANCE_PAGE_SIZE
            ? { page: data.page, pageSize: data.pageSize, total: data.total, onPageChange: setPage, disabled: query.isFetching, itemLabel: "remises" }
            : undefined
        }
      />

      <ConfirmDialog
        open={toVerify !== null}
        onOpenChange={(open) => !open && setToVerify(null)}
        title={`Confirmer la réception de la remise ${toVerify ? remittanceLabel(toVerify) : ""} ?`}
        description={
          toVerify
            ? `Vous confirmez avoir reçu de ${courierOf(toVerify)} les espèces de ${formatCount(toVerify.itemsCount)} commande${toVerify.itemsCount > 1 ? "s" : ""}. Ces espèces sont alors sous la responsabilité de votre agence jusqu'à leur encaissement par Feredia.`
            : ""
        }
        confirmLabel="Confirmer la réception"
        confirmIcon={CheckCircle2}
        onConfirm={() =>
          toVerify ? run({ type: "verify", id: toVerify.id }, `Remise ${remittanceLabel(toVerify)} confirmée.`).then(() => setToVerify(null)) : undefined
        }
      />

      <Dialog open={toDispute !== null} onOpenChange={(open) => !open && !action.isPending && setToDispute(null)}>
        <DialogContent
          size="sm"
          title={`Contester la remise ${toDispute ? remittanceLabel(toDispute) : ""} ?`}
          description="La remise est signalée à l'équipe Feredia, qui examine l'écart avec vous et le livreur. Une remise contestée ne peut plus être confirmée."
          footer={
            <>
              <DialogClose asChild>
                <Button disabled={action.isPending}>Annuler</Button>
              </DialogClose>
              <Button type="submit" form={DISPUTE_FORM} variant="destructive" icon={MessageSquareWarning} loading={action.isPending}>
                Contester la remise
              </Button>
            </>
          }
        >
          {toDispute && (
            <DisputeForm
              onSubmit={(reason) =>
                run({ type: "dispute", id: toDispute.id, reason }, `Remise ${remittanceLabel(toDispute)} contestée.`).then(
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
