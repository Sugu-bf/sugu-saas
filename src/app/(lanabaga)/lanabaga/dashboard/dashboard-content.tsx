"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AlertTriangle, ArrowRight, ChevronRight, CircleCheck, Clock, FileSignature, HandCoins, Package, Send, ShieldCheck, Store, UserPlus, Users } from "@/components/icons";
import { Avatar, Badge, Button, Card, DataTable, ErrorState, PageHeader, Skeleton, Stat, StatusBadge, type DataTableColumn } from "@/design-system";
import { useSession } from "@/features/auth";
import { KpiRow, LanayaPage, Panel, formatPhone, useLanayaDates } from "@/features/lanaya/components/frame";
import { useLanayaOverview } from "@/features/lanaya/hooks";
import type { LanayaOverview } from "@/features/lanaya/contract";
import { describeLanayaFailure } from "@/features/lanaya/errors";
import type { LanayaT } from "@/features/lanaya/i18n";

/**
 * Tableau de bord du Lanabaga (maquette 8). Every figure comes from the
 * server; before the assignments of Lot 2 no seller is "active", and the
 * board says so. No chart (the mission asks for a light home), and the
 * commissions block says plainly that nothing is computed in this phase.
 */
export function DashboardContent() {
  const t = useTranslations("lanaya.dashboard");
  const { data: user } = useSession();
  const overview = useLanayaOverview();
  const firstName = user?.name?.split(" ")[0] ?? "";

  const header = (
    <PageHeader
      title={firstName ? t("greetingNamed", { name: firstName }) : t("greeting")}
      titleAddon={<Badge tone="success" icon={CircleCheck}>{t("admitted")}</Badge>}
      description={t("description")}
      hideDescriptionOnPhone
      primaryAction={{ label: t("invite"), icon: Send, href: "/lanabaga/prospects#invitation" }}
    />
  );

  if (overview.isError) {
    return (
      <LanayaPage>
        {header}
        <Card flush>
          <ErrorState title={t("loadError")} description={describeLanayaFailure(overview.error).message} onRetry={() => overview.refetch()} retrying={overview.isFetching} />
        </Card>
      </LanayaPage>
    );
  }

  const data = overview.data;
  const loading = !overview.isSuccess;

  return (
    <LanayaPage aria-busy={loading || undefined}>
      {header}

      <KpiRow label={t("kpis.label")}>
        <Stat layout="figure" label={t("kpis.active")} icon={Users} value={data ? `${data.capacity.active} / ${data.capacity.effective}` : "—"} hint={t("kpis.activeHint")} loading={loading} />
        <Stat layout="figure" label={t("kpis.invitations")} icon={Send} value={data?.counts.invitations_open ?? "—"} hint={t("kpis.invitationsHint")} loading={loading} />
        <Stat layout="figure" label={t("kpis.actions")} icon={AlertTriangle} value={data?.counts.actions_required ?? "—"} hint={t("kpis.actionsHint")} loading={loading} />
        <Stat layout="figure" label={t("kpis.capacity")} icon={Package} value={data?.capacity.available ?? "—"} hint={t("kpis.capacityHint")} loading={loading} />
      </KpiRow>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <SellersCard data={data} loading={loading} />
        <ActionsCard data={data} loading={loading} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <RecentLeadsCard data={data} loading={loading} />
        <StatusCard data={data} loading={loading} />
        <CommissionsCard />
      </div>
    </LanayaPage>
  );
}

/** One row of « Mes vendeurs »: a store entrusted to the Lanabaga, or only introduced by them. */
interface SellerRow {
  id: string;
  name: string;
  city: string | null;
  phone: string | null;
  relation: "active" | "proposed" | "introduced";
  since: string | null;
}

const RELATION_BADGE: Record<SellerRow["relation"], { tone: "success" | "warning" | "neutral" }> = {
  active: { tone: "success" },
  proposed: { tone: "warning" },
  introduced: { tone: "neutral" },
};

/** Entrusted stores first (DEC-29), then those only introduced; a store appears once. */
function sellerRows(data: LanayaOverview | undefined, t: LanayaT): SellerRow[] {
  if (!data) return [];
  const rows: SellerRow[] = data.assigned.map((assignment) => ({
    id: assignment.store?.id ?? assignment.id,
    name: assignment.store?.name ?? t("dashboard.sellers.storeFallback"),
    city: assignment.store?.city ?? null,
    phone: null,
    relation: assignment.status.value === "active" ? "active" : "proposed",
    since: assignment.status.value === "active" ? assignment.accepted_at : assignment.proposed_at,
  }));
  for (const invitation of data.sellers) {
    const id = invitation.store?.id ?? invitation.id;
    const entrusted = rows.find((row) => row.id === id);
    if (entrusted) {
      entrusted.phone ??= invitation.phone;
      continue;
    }
    rows.push({ id, name: invitation.store?.name ?? invitation.company_name, city: invitation.store?.city ?? null, phone: invitation.phone, relation: "introduced", since: invitation.accepted_at });
  }
  return rows;
}

function sellerColumns(t: LanayaT, date: (iso: string | null | undefined) => string): DataTableColumn<SellerRow>[] {
  return [
  {
    id: "seller",
    header: t("dashboard.sellers.columns.seller"),
    mobile: "title",
    cell: (row) => (
      <span className="flex min-w-0 items-center gap-3">
        <Avatar name={row.name} />
        <span className="min-w-0">
          <span className="block truncate font-medium text-foreground">{row.name}</span>
          {row.phone && <span className="block truncate text-meta text-foreground-muted tabular-nums">{formatPhone(row.phone)}</span>}
        </span>
      </span>
    ),
  },
  {
    id: "status",
    header: t("dashboard.sellers.columns.status"),
    mobile: "badge",
    cell: (row) => <Badge tone={RELATION_BADGE[row.relation].tone}>{t(`dashboard.sellers.relation.${row.relation}`)}</Badge>,
  },
  { id: "city", header: t("dashboard.sellers.columns.city"), cell: (row) => row.city ?? <span className="text-foreground-muted">—</span>, mobileCell: (row) => row.city },
  { id: "since", header: t("dashboard.sellers.columns.since"), className: "whitespace-nowrap", cell: (row) => date(row.since) },
  ];
}

function SellersCard({ data, loading }: { data?: LanayaOverview; loading: boolean }) {
  const t = useTranslations("lanaya");
  const { date } = useLanayaDates();
  return (
    <DataTable
      caption={t("dashboard.sellers.title")}
      header={{
        title: t("dashboard.sellers.title"),
        description: t("dashboard.sellers.description"),
        actions: (
          <Button asChild size="compact" variant="outline" trailingIcon={ArrowRight}>
            <Link href="/lanabaga/sellers">{t("dashboard.sellers.seeAll")}</Link>
          </Button>
        ),
      }}
      columns={sellerColumns(t, date)}
      rows={sellerRows(data, t)}
      getRowId={(row) => row.id}
      state={loading ? "loading" : "ready"}
      loadingRowCount={3}
      tableFrom="narrow"
      empty={{
        icon: Store,
        title: t("dashboard.sellers.emptyTitle"),
        description: t("dashboard.sellers.emptyDescription"),
        action: (
          <Button asChild size="compact" variant="outline" icon={UserPlus}>
            <Link href="/lanabaga/prospects">{t("dashboard.sellers.addLead")}</Link>
          </Button>
        ),
      }}
    />
  );
}

/** The actions the server may list, each with its words (`dashboard.actions.<key>`). */
const ACTION_COPY: Record<string, { key: "invitationsExpiring" | "invitationsWaiting"; href: string; icon: typeof Clock }> = {
  invitations_expiring: { key: "invitationsExpiring", href: "/lanabaga/invitations", icon: Clock },
  invitations_waiting: { key: "invitationsWaiting", href: "/lanabaga/invitations", icon: Send },
};

function ActionsCard({ data, loading }: { data?: LanayaOverview; loading: boolean }) {
  const t = useTranslations("lanaya.dashboard.actions");
  // The moment the board was opened: the count of days stays stable across renders.
  const [now] = useState(() => Date.now());
  const agreementSoon = (() => {
    const until = data?.profile.agreement?.valid_until;
    if (!until) return null;
    const days = Math.ceil((new Date(until).getTime() - now) / 86_400_000);
    return days <= 30 ? days : null;
  })();
  const count = (data?.actions.length ?? 0) + (agreementSoon !== null ? 1 : 0);

  return (
    <Panel title={t("title")} description={t("description")} actions={count > 0 ? <Badge tone="warning">{t("count", { count })}</Badge> : undefined}>
      {loading ? (
        <Skeleton className="h-24 rounded-control" />
      ) : count === 0 ? (
        <p className="text-body text-foreground-muted">{t("none")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {agreementSoon !== null && (
            <ActionRow icon={FileSignature} title={t("agreement.title")} body={t("agreement.body", { count: agreementSoon })} href="/lanabaga/compliance" />
          )}
          {data?.actions.map((action) => {
            const copy = ACTION_COPY[action.key];
            return copy ? <ActionRow key={action.key} icon={copy.icon} title={t(`${copy.key}.title`)} body={t(`${copy.key}.body`, { count: action.count })} href={copy.href} /> : null;
          })}
        </ul>
      )}
    </Panel>
  );
}

function ActionRow({ icon: Icon, title, body, href }: { icon: typeof Clock; title: string; body: string; href: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 rounded-control border border-border p-3 hover:bg-surface-subtle focus-visible:outline-2">
        <Icon className="size-5 shrink-0 text-foreground-subtle" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-body font-medium text-foreground">{title}</span>
          <span className="block text-label font-normal text-foreground-muted">{body}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
      </Link>
    </li>
  );
}

function RecentLeadsCard({ data, loading }: { data?: LanayaOverview; loading: boolean }) {
  const t = useTranslations("lanaya.dashboard.leads");
  const { relative } = useLanayaDates();
  return (
    <Panel
      title={t("title")}
      description={t("description")}
      actions={
        <Button asChild size="compact" variant="quiet" trailingIcon={ArrowRight}>
          <Link href="/lanabaga/prospects">{t("seeAll")}</Link>
        </Button>
      }
    >
      {loading ? (
        <Skeleton className="h-28 rounded-control" />
      ) : !data || data.recent_leads.length === 0 ? (
        <p className="text-body text-foreground-muted">{t("none")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {data.recent_leads.map((lead) => (
            <li key={lead.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <Avatar name={lead.contact_name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-medium text-foreground">{lead.contact_name}</p>
                <p className="truncate text-meta text-foreground-muted">{lead.city}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-meta text-foreground-subtle">{relative(lead.created_at)}</span>
                <StatusBadge domain="lanayaLead" code={lead.status.value} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function StatusCard({ data, loading }: { data?: LanayaOverview; loading: boolean }) {
  const t = useTranslations("lanaya.dashboard.status");
  const { date } = useLanayaDates();
  const agreement = data?.profile.agreement;
  return (
    <Panel title={t("title")} description={t("description")}>
      {loading || !data ? (
        <Skeleton className="h-28 rounded-control" />
      ) : (
        <ul className="flex flex-col gap-2">
          <StatusRow icon={FileSignature} ok={!!agreement?.in_force} title={agreement?.in_force ? t("agreementValid") : t("agreementToFix")} body={agreement ? (agreement.valid_until ? t("signedUntil", { signed: date(agreement.signed_at), until: date(agreement.valid_until) }) : t("signed", { signed: date(agreement.signed_at) })) : t("noAgreement")} />
          <StatusRow icon={ShieldCheck} ok={data.profile.identity_status.value === "verified"} title={t("identity", { status: data.profile.identity_status.label })} body={t("identityBody")} />
          {/* Pas de badge avant qu'il ne soit gagné (cahier §16-17) : un niveau, sans score. */}
          <StatusRow icon={Users} ok title={t("level", { level: data.level.label })} body={t("levelBody")} />
        </ul>
      )}
    </Panel>
  );
}

function StatusRow({ icon: Icon, ok, title, body }: { icon: typeof Clock; ok: boolean; title: string; body: string }) {
  return (
    <li className="flex items-start gap-3 rounded-control border border-border p-3">
      <Icon className={ok ? "mt-0.5 size-5 shrink-0 text-success-icon" : "mt-0.5 size-5 shrink-0 text-warning-icon"} aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-body font-medium text-foreground">{title}</span>
        <span className="block text-label font-normal text-foreground-muted">{body}</span>
      </span>
    </li>
  );
}

/** Required by the specification (§21.1, mission §26): shown, and honestly empty. */
function CommissionsCard() {
  const t = useTranslations("lanaya.dashboard.commissions");
  return (
    <Panel title={t("title")} description={t("description")}>
      <div className="flex items-start gap-3">
        <HandCoins className="mt-0.5 size-5 shrink-0 text-foreground-subtle" aria-hidden="true" />
        <p className="text-body text-foreground-muted">
          {t("body")}
        </p>
      </div>
    </Panel>
  );
}
