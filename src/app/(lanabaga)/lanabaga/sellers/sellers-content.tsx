"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { ExternalLink, MessagesSquare, Store, UserPlus } from "@/components/icons";
import { Alert, Avatar, Badge, Button, DataTable, PageHeader, StatusBadge, type DataTableColumn } from "@/design-system";
import { LanayaPage, formatPhone, useLanayaDates } from "@/features/lanaya/components/frame";
import { NetworkTabs } from "@/features/lanaya/components/network";
import type { LanayaAssignment, LanayaInvitation } from "@/features/lanaya/contract";
import { describeLanayaFailure } from "@/features/lanaya/errors";
import type { LanayaT } from "@/features/lanaya/i18n";
import { useLanayaAssignments, useLanayaSellers } from "@/features/lanaya/hooks";
import { startLanabagaConversation } from "@/features/messaging/api";
import { env } from "@/lib/env";
import { loadStateOf } from "@/lib/query/load-state";

/** The public page of the shop, on the marketplace (the same address as the seller's own "Voir ma boutique"). */
const storeHref = (slug: string) => `${env.NEXT_PUBLIC_MARKETPLACE_URL.replace(/\/+$/, "")}/store/${encodeURIComponent(slug)}`;

type DateOf = (iso: string | null | undefined) => string;

function introducedColumns(t: LanayaT, date: DateOf): DataTableColumn<LanayaInvitation>[] {
  return [
  {
    id: "store",
    header: t("sellers.columns.store"),
    mobile: "title",
    cell: (seller) => (
      <span className="flex min-w-0 items-center gap-3">
        <Avatar name={seller.store?.name ?? seller.company_name} />
        <span className="min-w-0">
          <span className="block truncate font-medium text-foreground">{seller.store?.name ?? seller.company_name}</span>
          <span className="block truncate text-meta text-foreground-muted">{seller.contact_name}</span>
        </span>
      </span>
    ),
  },
  { id: "phone", header: t("sellers.columns.phone"), className: "whitespace-nowrap tabular-nums", cell: (seller) => formatPhone(seller.phone) },
  {
    id: "status",
    header: t("sellers.columns.status"),
    mobile: "badge",
    cell: (seller) => (seller.store_active ? <Badge tone="success">{t("sellers.active")}</Badge> : <Badge tone="neutral">{t("sellers.inactive")}</Badge>),
  },
  {
    id: "city",
    header: t("sellers.columns.city"),
    cell: (seller) => seller.store?.city ?? <span className="text-foreground-muted">—</span>,
    mobileCell: (seller) => seller.store?.city ?? null,
  },
  { id: "accepted", header: t("sellers.columns.introducedOn"), className: "whitespace-nowrap", cell: (seller) => date(seller.accepted_at) },
  ];
}

/** Stores SUGU entrusted to the Lanabaga: active once their seller agreed (DEC-30). */
/** Opens (or finds again) the conversation with the seller of an entrusted store, then goes to it. */
function WriteToSeller({ assignment }: { assignment: LanayaAssignment }) {
  const t = useTranslations("lanaya.sellers");
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const storeId = assignment.store?.id;
  if (!storeId || assignment.status.value !== "active") return null;

  async function write() {
    setOpening(true);
    try {
      const conversation = await startLanabagaConversation(storeId!);
      router.push(`/lanabaga/messages/${encodeURIComponent(conversation.id)}`);
    } catch (failure) {
      toast.error(describeLanayaFailure(failure).message);
      setOpening(false);
    }
  }

  return (
    <Button size="compact" icon={MessagesSquare} loading={opening} onClick={write} aria-label={assignment.store?.name ? t("writeTo", { store: assignment.store.name }) : t("writeToFallback")}>
      {t("write")}
    </Button>
  );
}

function assignedColumns(t: LanayaT, date: DateOf): DataTableColumn<LanayaAssignment>[] {
  return [
  {
    id: "store",
    header: t("sellers.columns.store"),
    mobile: "title",
    cell: (assignment) => (
      <span className="flex min-w-0 items-center gap-3">
        <Avatar name={assignment.store?.name ?? t("dashboard.sellers.storeFallback")} />
        <span className="block truncate font-medium text-foreground">{assignment.store?.name ?? "—"}</span>
      </span>
    ),
  },
  { id: "status", header: t("sellers.columns.status"), mobile: "badge", cell: (assignment) => <StatusBadge domain="lanayaAssignment" code={assignment.status.value} /> },
  {
    id: "city",
    header: t("sellers.columns.city"),
    cell: (assignment) => assignment.store?.city ?? <span className="text-foreground-muted">—</span>,
    mobileCell: (assignment) => assignment.store?.city ?? null,
  },
  {
    id: "since",
    header: t("sellers.columns.since"),
    className: "whitespace-nowrap",
    cell: (assignment) => (assignment.status.value === "active" ? date(assignment.accepted_at) : t("sellers.proposedOn", { date: date(assignment.proposed_at) })),
  },
  ];
}

export function SellersContent() {
  const t = useTranslations("lanaya");
  const { date } = useLanayaDates();
  const sellers = useLanayaSellers();
  const assignments = useLanayaAssignments();
  const total = sellers.data?.meta.total;
  const past = assignments.data?.past ?? [];

  return (
    <LanayaPage>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <PageHeader className="min-w-0 flex-1" title={t("sellers.title")} description={t("sellers.description")} hideDescriptionOnPhone />
        <NetworkTabs current="sellers" />
      </div>

      <DataTable
        caption={t("sellers.assigned.title")}
        header={{ title: t("sellers.assigned.title"), description: t("sellers.assigned.description") }}
        columns={assignedColumns(t, date)}
        rows={assignments.data?.items ?? []}
        rowActions={(assignment) => <WriteToSeller assignment={assignment} />}
        getRowId={(assignment) => assignment.id}
        state={loadStateOf(assignments)}
        error={{
          title: t("sellers.assigned.loadError"),
          description: describeLanayaFailure(assignments.error).message,
          onRetry: () => assignments.refetch(),
          retrying: assignments.isFetching,
        }}
        empty={{
          icon: Store,
          title: t("sellers.assigned.emptyTitle"),
          description: t("sellers.assigned.emptyDescription"),
        }}
        mobileRowActions="footer"
      />

      {past.length > 0 && (
        <p className="text-label font-normal text-foreground-muted">
          {t("sellers.past", { list: past.map((assignment) => `${assignment.store?.name ?? t("dashboard.sellers.storeFallback")} (${assignment.status.label.toLowerCase()})`).join(", ") })}
        </p>
      )}

      <Alert tone="info" title={t("sellers.noticeTitle")}>
        {t("sellers.noticeBody")}
      </Alert>

      <DataTable
        caption={t("sellers.introduced.title")}
        header={{ title: t("sellers.introduced.title"), description: total !== undefined ? t("sellers.introduced.count", { count: total }) : undefined }}
        columns={introducedColumns(t, date)}
        rows={sellers.data?.items ?? []}
        getRowId={(seller) => seller.id}
        state={loadStateOf(sellers)}
        error={{
          title: t("sellers.introduced.loadError"),
          description: describeLanayaFailure(sellers.error).message,
          onRetry: () => sellers.refetch(),
          retrying: sellers.isFetching,
        }}
        empty={{
          icon: Store,
          title: t("sellers.introduced.emptyTitle"),
          description: t("sellers.introduced.emptyDescription"),
          action: (
            <Button asChild variant="outline" icon={UserPlus}>
              <Link href="/lanabaga/prospects">{t("dashboard.invite")}</Link>
            </Button>
          ),
        }}
        rowActions={(seller) =>
          seller.store?.slug && seller.store_active ? (
            <Button asChild size="compact" variant="quiet" icon={ExternalLink}>
              <a href={storeHref(seller.store.slug)} target="_blank" rel="noopener noreferrer">
                {t("sellers.seeStore")}
              </a>
            </Button>
          ) : null
        }
        mobileRowActions="footer"
      />
    </LanayaPage>
  );
}
