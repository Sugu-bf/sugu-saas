"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Ban, Send, X } from "@/components/icons";
import { useTranslations } from "next-intl";
import { Avatar, Button, ConfirmDialog, DataTable, PageHeader, StatusBadge, Toolbar, ToolbarFilter, lanayaInvitationStatus, useStatusTranslator, type DataTableColumn } from "@/design-system";
import { LanayaPage, formatPhone, useLanayaDates } from "@/features/lanaya/components/frame";
import { NetworkTabs } from "@/features/lanaya/components/network";
import type { LanayaInvitation } from "@/features/lanaya/contract";
import { describeLanayaFailure } from "@/features/lanaya/errors";
import type { LanayaT } from "@/features/lanaya/i18n";
import { useLanayaInvitations, useRevokeInvitation } from "@/features/lanaya/hooks";
import { loadStateOf } from "@/lib/query/load-state";

/** What the answer of the seller was, or until when it is awaited: the date on one line, the store under it. */
function Outcome({ invitation }: { invitation: LanayaInvitation }) {
  const t = useTranslations("lanaya.invitations.outcome");
  const { shortDate } = useLanayaDates();
  const line = (text: string) => <span className="block whitespace-nowrap">{text}</span>;
  switch (invitation.status.value) {
    case "open":
      return line(t("until", { date: shortDate(invitation.expires_at) }));
    case "accepted":
      return (
        <>
          {line(t("on", { date: shortDate(invitation.accepted_at) }))}
          {invitation.store && <span className="block truncate text-meta text-foreground-muted">{invitation.store.name}</span>}
        </>
      );
    case "expired":
      return line(t("on", { date: shortDate(invitation.expires_at) }));
    default:
      return <span className="text-foreground-muted">—</span>;
  }
}

function columns(t: LanayaT, shortDate: (iso: string | null | undefined) => string): DataTableColumn<LanayaInvitation>[] {
  return [
  {
    id: "seller",
    header: t("invitations.columns.seller"),
    mobile: "title",
    cell: (invitation) => (
      <span className="flex min-w-0 items-center gap-3">
        <Avatar name={invitation.contact_name} />
        <span className="min-w-0">
          <span className="block truncate font-medium text-foreground">{invitation.contact_name}</span>
          <span className="block truncate text-meta text-foreground-muted">{invitation.company_name}</span>
        </span>
      </span>
    ),
  },
  { id: "phone", header: t("invitations.columns.phone"), className: "whitespace-nowrap tabular-nums", cell: (invitation) => formatPhone(invitation.phone) },
  { id: "status", header: t("invitations.columns.status"), mobile: "badge", cell: (invitation) => <StatusBadge domain="lanayaInvitation" code={invitation.status.value} /> },
  { id: "outcome", header: t("invitations.columns.outcome"), className: "@2xl:max-w-48", cell: (invitation) => <Outcome invitation={invitation} /> },
  { id: "created", header: t("invitations.columns.created"), mobile: "detail", className: "whitespace-nowrap", cell: (invitation) => shortDate(invitation.created_at) },
  ];
}

export function InvitationsContent() {
  const t = useTranslations("lanaya");
  const ts = useStatusTranslator();
  const { shortDate } = useLanayaDates();
  const statusOptions = [{ value: "", label: t("invitations.allStatuses") }, ...lanayaInvitationStatus.options(ts)];
  const [status, setStatus] = useState("");
  const [revoking, setRevoking] = useState<LanayaInvitation | null>(null);
  const invitations = useLanayaInvitations(status || undefined);
  const revoke = useRevokeInvitation();

  async function confirmRevoke() {
    if (!revoking) return;
    try {
      await revoke.mutateAsync(revoking.id);
      toast.success(t("invitations.revoked"));
    } catch (error) {
      toast.error(describeLanayaFailure(error).message);
      throw error;
    }
  }

  return (
    <LanayaPage>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <PageHeader
          className="min-w-0 flex-1"
          title={t("invitations.title")}
          description={t("invitations.description")}
          hideDescriptionOnPhone
          // The form lives with the prospects (mockup 6): one place to invite from.
          primaryAction={{ label: t("dashboard.invite"), icon: Send, href: "/lanabaga/prospects#invitation" }}
        />
        <NetworkTabs current="invitations" />
      </div>

      <div className="flex min-w-0 flex-col gap-3">
          <Toolbar
            className="rounded-panel border border-border bg-surface p-3"
            filters={<ToolbarFilter label={t("invitations.columns.status")} hideLabelInline value={status} onValueChange={setStatus} options={statusOptions} />}
            activeFilterCount={status ? 1 : 0}
            onResetFilters={() => setStatus("")}
          />
          <DataTable
            caption={t("invitations.title")}
            header={{ title: t("invitations.tableTitle"), description: t("invitations.tableDescription") }}
            columns={columns(t, shortDate)}
            rows={invitations.data?.items ?? []}
            getRowId={(invitation) => invitation.id}
            state={loadStateOf(invitations)}
            refreshing={invitations.isFetching && invitations.isSuccess}
            error={{
              title: t("invitations.loadError"),
              description: describeLanayaFailure(invitations.error).message,
              onRetry: () => invitations.refetch(),
              retrying: invitations.isFetching,
            }}
            empty={
              status
                ? {
                    title: t("invitations.emptyFiltered"),
                    action: (
                      <Button icon={X} onClick={() => setStatus("")}>
                        {t("common.showAll")}
                      </Button>
                    ),
                  }
                : { icon: Send, title: t("invitations.emptyTitle"), description: t("invitations.emptyDescription") }
            }
            rowActions={(invitation) =>
              invitation.status.value === "open" ? (
                <Button size="compact" variant="quiet" icon={Ban} onClick={() => setRevoking(invitation)}>
                  {t("invitations.revoke")}
                </Button>
              ) : null
            }
            mobileRowActions="footer"
          />
      </div>

      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title={t("invitations.revokeTitle")}
        description={revoking ? t("invitations.revokeDescription", { name: revoking.contact_name, company: revoking.company_name }) : ""}
        confirmLabel={t("invitations.revokeConfirm")}
        confirmIcon={Ban}
        tone="danger"
        onConfirm={confirmRevoke}
      />
    </LanayaPage>
  );
}
