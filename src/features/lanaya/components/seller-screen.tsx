"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { CircleCheck, HandHeart, Handshake, MapPin, MessageSquareQuote, MessagesSquare, ShieldCheck, Undo2, UserCheck, UserMinus, Users, Wallet, X, type AppIcon } from "@/components/icons";
import { Alert, Avatar, Badge, Button, Card, Checkbox, ConfirmDialog, ErrorState, PageHeader, Radio, RadioGroup, Skeleton } from "@/design-system";
import { LANABAGA_FILE_PATH } from "@/lib/auth/session-user";
import { startSellerLanayaConversation } from "@/features/messaging/api";
import { ApiError } from "@/lib/http/api-error";
import { LanayaPage, Panel, useLanayaDates } from "./frame";
import type { InvitationPreview, LanabagaPublicCard, SellerLanaya } from "../contract";

type SellerStore = SellerLanaya["stores"][number];
import { describeLanayaFailure } from "../errors";
import { isInvitationToken, useAnswerInvitation, useAssignmentAnswer, useInvitationPreview, useSellerLanaya } from "../hooks";

// ============================================================
// Programme Lanaya, côté vendeur (maquettes 3 et 4).
//
// Who introduced each shop (first accepted invitation, DEC-23), the
// decision on an invitation opened from its link, and the main Lanabaga
// of the shop: SUGU proposes one, the seller accepts or declines (DEC-30),
// and may end it whenever they want. Every consent is a box the seller
// ticks; every button says exactly what is recorded. The follow-up and the
// badge come with later lots and are not drawn.
// ============================================================

export function SellerLanayaScreen() {
  const t = useTranslations("lanaya.seller");
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const raw = params.get("invitation");
  const token = isInvitationToken(raw) ? raw : null;

  const seller = useSellerLanaya();
  const preview = useInvitationPreview(token);
  const introduced = seller.data?.stores.filter((store) => store.introduced_by) ?? [];
  const assigned = seller.data?.stores.filter((store) => store.assignment) ?? [];
  const proposed = seller.data?.stores.filter((store) => store.proposal) ?? [];
  const closeInvitation = () => router.replace(pathname);

  return (
    <LanayaPage>
      <PageHeader title={t("title")} description={t("description")} hideDescriptionOnPhone />

      <Card className="flex flex-col gap-3">
        <p className="text-meta font-semibold tracking-wide text-primary uppercase">{t("hero.eyebrow")}</p>
        <h2 className="text-section-title text-foreground md:text-[1.375rem] md:leading-snug">{t("hero.title")}</h2>
        <p className="max-w-3xl text-body text-foreground-muted">
          {t("hero.body")}
        </p>
        <ul className="mt-1 grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
          <Benefit icon={Users} title={t("hero.personalTitle")} body={t("hero.personalBody")} />
          <Benefit icon={ShieldCheck} title={t("hero.admittedTitle")} body={t("hero.admittedBody")} />
        </ul>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel
          title={t("yours.title")}
          description={token ? t("yours.inviting") : assigned.length > 0 ? t("yours.main") : t("yours.introducer")}
        >
          {token ? (
            preview.data ? (
              <LanabagaCard card={preview.data.lanabaga} />
            ) : preview.isError ? (
              <p className="text-body text-foreground-muted">{t("decision.openFailed")}.</p>
            ) : (
              <Skeleton className="h-32 rounded-control" />
            )
          ) : seller.isError ? (
            <ErrorState title={t("yours.loadError")} description={describeLanayaFailure(seller.error).message} onRetry={() => seller.refetch()} retrying={seller.isFetching} />
          ) : !seller.data ? (
            <Skeleton className="h-32 rounded-control" />
          ) : assigned.length > 0 ? (
            <div className="flex flex-col gap-4">
              {assigned.map((store) => (
                <MainLanabaga key={store.id} store={store} several={(seller.data?.stores.length ?? 0) > 1} />
              ))}
            </div>
          ) : introduced.length === 0 ? (
            <p className="text-body text-foreground-muted">
              {t("yours.none")}
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {introduced.map((store) => (
                <div key={store.id} className="flex flex-col gap-2">
                  {(seller.data?.stores.length ?? 0) > 1 && <p className="text-label text-foreground-muted">{store.name}</p>}
                  <LanabagaCard card={store.introduced_by!} />
                </div>
              ))}
            </div>
          )}
        </Panel>

        {token ? (
          <DecisionCard token={token} preview={preview.data} error={preview.isError ? preview.error : null} onDone={closeInvitation} />
        ) : proposed.length > 0 ? (
          <div className="flex flex-col gap-4">
            {proposed.map((store) => (
              <ProposalCard key={store.id} store={store} />
            ))}
          </div>
        ) : assigned.length > 0 ? (
          <Panel title={t("support.title")} description={t("support.description")}>
            <p className="text-body text-foreground">
              {t("support.body")}
            </p>
          </Panel>
        ) : introduced.length > 0 ? (
          <Panel title={t("next.title")} description={t("next.description")}>
            <p className="text-body text-foreground">
              {t("next.body")}
            </p>
          </Panel>
        ) : (
          <Panel title={t("join.title")} description={t("join.description")}>
            <ol className="flex flex-col gap-3 text-body text-foreground">
              <Step index={1}>{t("join.step1")}</Step>
              <Step index={2}>{t("join.step2")}</Step>
              <Step index={3}>{t("join.step3")}</Step>
            </ol>
          </Panel>
        )}
      </div>

      {token && proposed.length > 0 && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {proposed.map((store) => (
            <ProposalCard key={store.id} store={store} />
          ))}
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={t("changes.title")} description={t("changes.description")}>
          <ul className="grid gap-4 sm:grid-cols-2">
            <Benefit icon={UserCheck} title={t("changes.identifiedTitle")} body={t("changes.identifiedBody")} />
            <Benefit icon={HandHeart} title={t("changes.adviceTitle")} body={t("changes.adviceBody")} />
            <Benefit icon={Wallet} title={t("changes.paymentsTitle")} body={t("changes.paymentsBody")} />
            <Benefit icon={CircleCheck} title={t("changes.feesTitle")} body={t("changes.feesBody")} />
          </ul>
          <p className="mt-4 border-t border-border pt-3 text-meta text-foreground-muted">{t("changes.disclaimer")}</p>
        </Panel>

        <Panel title={t("history.title")} description={t("history.description")}>
          <History seller={seller.data} preview={token ? preview.data : undefined} />
        </Panel>
      </div>

      <p className="text-label font-normal text-foreground-muted">
        {t.rich("apply", {
          link: (chunks) => (
            <Link href={LANABAGA_FILE_PATH} className="rounded-compact font-medium text-foreground underline underline-offset-2 hover:text-primary">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </LanayaPage>
  );
}

/** The main Lanabaga of one shop, accepted by the seller, and the way out of it. */
function MainLanabaga({ store, several }: { store: SellerStore; several: boolean }) {
  const t = useTranslations("lanaya.seller");
  const { date } = useLanayaDates();
  const { end } = useAssignmentAnswer();
  const router = useRouter();
  const [ending, setEnding] = useState(false);
  const [opening, setOpening] = useState(false);
  const assignment = store.assignment!;
  const name = assignment.lanabaga?.name ?? t("fallback.yours");

  // The conversation is found or opened by the server, then read in « Messages » like the others (DEC-33).
  async function write() {
    setOpening(true);
    try {
      const id = await startSellerLanayaConversation(store.id);
      router.push(`/vendor/messages/${encodeURIComponent(id)}`);
    } catch (failure) {
      toast.error(describeLanayaFailure(failure).message);
      setOpening(false);
    }
  }

  async function confirmEnd() {
    try {
      await end.mutateAsync({ id: assignment.id });
      toast.success(t("main.ended"));
    } catch (failure) {
      toast.error(describeLanayaFailure(failure).message);
      throw failure;
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {several && <p className="text-label text-foreground-muted">{store.name}</p>}
      {assignment.lanabaga && <LanabagaCard card={assignment.lanabaga} />}
      <p className="text-meta text-foreground-muted">{t("main.since", { store: store.name, date: date(assignment.accepted_at) })}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="compact" variant="primary" icon={MessagesSquare} loading={opening} onClick={write}>
          {t("main.write", { name })}
        </Button>
        <Button size="compact" variant="quiet" icon={UserMinus} onClick={() => setEnding(true)}>
          {t("main.end")}
        </Button>
      </div>
      <ConfirmDialog
        open={ending}
        onOpenChange={setEnding}
        title={t("main.endTitle")}
        description={t("main.endDescription", { name: assignment.lanabaga?.name ?? t("fallback.this"), store: store.name })}
        confirmLabel={t("main.endConfirm")}
        confirmIcon={UserMinus}
        tone="danger"
        onConfirm={confirmEnd}
      />
    </div>
  );
}

/** SUGU proposes a main Lanabaga for one shop (DEC-30): nothing is active before the seller ticks and accepts. */
function ProposalCard({ store }: { store: SellerStore }) {
  const t = useTranslations("lanaya.seller");
  const tc = useTranslations("lanaya.common");
  const { date } = useLanayaDates();
  const { accept, decline } = useAssignmentAnswer();
  const [consent, setConsent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const proposal = store.proposal!;
  const name = proposal.lanabaga?.name ?? t("fallback.this");
  const current = store.assignment?.lanabaga?.name ?? null;

  async function confirm() {
    setProblem(null);
    if (!consent) {
      setProblem(t("consentRequired"));
      return;
    }
    try {
      await accept.mutateAsync(proposal.id);
      toast.success(t("proposal.accepted"));
    } catch (failure) {
      setProblem(describeLanayaFailure(failure).message);
    }
  }

  async function refuse() {
    try {
      await decline.mutateAsync(proposal.id);
      toast.success(t("proposal.declined"));
    } catch (failure) {
      toast.error(describeLanayaFailure(failure).message);
      throw failure;
    }
  }

  return (
    <Panel title={t("proposal.title")} description={t("proposal.description", { store: store.name, date: date(proposal.proposed_at) })} icon={Handshake} tone="brand">
      <div className="flex flex-col gap-4">
        <p className="text-body text-foreground">
          {t.rich("proposal.body", { name, store: store.name, strong: (chunks) => <span className="font-medium">{chunks}</span> })}
          {current ? ` ${t("proposal.replaces", { name, current })}` : ""}
        </p>
        {proposal.lanabaga && <LanabagaCard card={proposal.lanabaga} />}
        <div className="rounded-control border border-border p-3">
          <Checkbox checked={consent} onChange={(e) => setConsent(e.target.checked)} label={proposal.consent.text} description={tc("version", { version: proposal.consent.version })} />
        </div>
        {problem && (
          <p role="alert" className="text-label font-normal text-danger-fg">
            {problem}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          {/* An invitation may be answered on the same page: each « Refuser » says what it refuses. */}
          <Button className="sm:flex-1" icon={Undo2} onClick={() => setDeclining(true)} disabled={accept.isPending} aria-label={t("proposal.declineFor", { store: store.name })}>
            {t("decline")}
          </Button>
          <Button className="sm:flex-[2]" variant="primary" icon={UserCheck} loading={accept.isPending} onClick={confirm}>
            {t("proposal.accept")}
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={declining}
        onOpenChange={setDeclining}
        title={t("proposal.declineTitle")}
        description={t("proposal.declineDescription", { name, store: store.name })}
        confirmLabel={t("proposal.declineConfirm")}
        confirmIcon={Undo2}
        onConfirm={refuse}
      />
    </Panel>
  );
}

function Benefit({ icon: Icon, title, body }: { icon: AppIcon; title: string; body: string }) {
  return (
    <li className="flex items-start gap-3">
      <Icon className="mt-0.5 size-5 shrink-0 text-foreground-subtle" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-body font-medium text-foreground">{title}</span>
        <span className="block text-label font-normal text-foreground-muted">{body}</span>
      </span>
    </li>
  );
}

function Step({ index, children }: { index: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-pill border border-border-strong text-meta font-medium text-foreground-muted tabular-nums" aria-hidden="true">
        {index}
      </span>
      <span className="min-w-0 pt-0.5">{children}</span>
    </li>
  );
}

/** Public facts only: name, city, specialties, code. No badge before Lot 6, no "Vérifié". */
export function LanabagaCard({ card }: { card: LanabagaPublicCard }) {
  const t = useTranslations("lanaya.seller.card");
  const name = card.name ?? "Lanabaga";
  return (
    <div className="flex flex-col gap-3 rounded-control border border-border p-4">
      <div className="flex items-start gap-3">
        <Avatar name={name} size="lg" />
        <div className="min-w-0">
          <p className="text-body font-semibold text-foreground">{name}</p>
          <p className="flex items-center gap-1 text-label font-normal text-foreground-muted">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            {card.city}
          </p>
          <p className="mt-1 text-meta text-foreground-muted">
            {card.account_active ? t("admitted") : t("inactive")} · <span className="whitespace-nowrap">{t("code", { code: card.public_code })}</span>
          </p>
        </div>
      </div>
      {card.specialties.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t("specialties")}>
          {card.specialties.map((specialty) => (
            <li key={specialty}>
              <Badge tone="neutral">{specialty}</Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DecisionCard({ token, preview, error, onDone }: { token: string; preview?: InvitationPreview; error: unknown; onDone: () => void }) {
  const t = useTranslations("lanaya.seller");
  const tc = useTranslations("lanaya.common");
  const { date } = useLanayaDates();
  const { accept, decline } = useAnswerInvitation(token);
  const [storeId, setStoreId] = useState<string | undefined>(undefined);
  const [consent, setConsent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const selected = storeId ?? (preview?.stores.length === 1 ? preview.stores[0].id : undefined);

  const header = { title: t("decision.title"), description: t("decision.description") };

  if (error) {
    const gone = error instanceof ApiError && error.status === 404;
    return (
      <Panel {...header}>
        <Alert
          tone={gone ? "info" : "danger"}
          title={gone ? t("decision.goneTitle") : t("decision.openFailed")}
          actions={
            <Button size="compact" icon={X} onClick={onDone}>
              {t("decision.close")}
            </Button>
          }
        >
          {gone ? t("decision.goneBody") : describeLanayaFailure(error).message}
        </Alert>
      </Panel>
    );
  }

  if (!preview) {
    return (
      <Panel {...header}>
        <Skeleton className="h-56 rounded-control" />
      </Panel>
    );
  }

  if (preview.self) {
    return (
      <Panel {...header}>
        <Alert tone="info" title={t("decision.selfTitle")}>
          {t("decision.selfBody")}
        </Alert>
      </Panel>
    );
  }

  if (preview.stores.length === 0) {
    return (
      <Panel {...header}>
        <Alert tone="info" title={t("decision.noStoreTitle")}>
          {t("decision.noStoreBody")}
        </Alert>
      </Panel>
    );
  }

  const name = preview.lanabaga.name ?? t("fallback.this");

  async function confirm() {
    setProblem(null);
    setStoreError(null);
    if (!selected) {
      setStoreError(t("decision.chooseStore"));
      return;
    }
    if (!consent) {
      setProblem(t("consentRequired"));
      return;
    }
    try {
      await accept.mutateAsync(selected);
      toast.success(t("decision.accepted"));
      onDone();
    } catch (failure) {
      setProblem(describeLanayaFailure(failure).message);
    }
  }

  async function refuse() {
    try {
      await decline.mutateAsync();
      toast.success(t("decision.declined"));
      onDone();
    } catch (failure) {
      toast.error(describeLanayaFailure(failure).message);
      throw failure;
    }
  }

  return (
    <Panel {...header}>
      <div className="flex flex-col gap-4">
        <p className="text-body text-foreground">
          {t.rich("decision.body", { name, company: preview.company_name, date: date(preview.expires_at), strong: (chunks) => <span className="font-medium">{chunks}</span> })}
        </p>
        {preview.message && (
          <blockquote className="flex gap-2 rounded-control border border-border bg-surface-subtle p-3 text-label font-normal text-foreground">
            <MessageSquareQuote className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
            <span className="min-w-0 break-words">{preview.message}</span>
          </blockquote>
        )}

        {preview.stores.length > 1 ? (
          <RadioGroup label={t("decision.store")} value={selected} onValueChange={setStoreId} error={storeError} required>
            {preview.stores.map((store) => (
              <Radio key={store.id} value={store.id} label={store.name} description={store.city ?? undefined} />
            ))}
          </RadioGroup>
        ) : (
          <p className="text-label font-normal text-foreground-muted">
            {t.rich("decision.storeLine", { store: preview.stores[0].name, strong: (chunks) => <span className="font-medium text-foreground">{chunks}</span> })}
          </p>
        )}

        <div className="rounded-control border border-border p-3">
          <Checkbox checked={consent} onChange={(e) => setConsent(e.target.checked)} label={preview.consent.text} description={tc("version", { version: preview.consent.version })} />
        </div>

        {problem && (
          <p role="alert" className="text-label font-normal text-danger-fg">
            {problem}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button className="sm:flex-1" icon={Undo2} onClick={() => setDeclining(true)} disabled={accept.isPending}>
            {t("decline")}
          </Button>
          <Button className="sm:flex-[2]" variant="primary" icon={UserCheck} loading={accept.isPending} onClick={confirm}>
            {t("decision.accept")}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={declining}
        onOpenChange={setDeclining}
        title={t("decision.declineTitle")}
        description={t("decision.declineDescription", { name })}
        confirmLabel={t("decision.declineConfirm")}
        confirmIcon={Undo2}
        onConfirm={refuse}
      />
    </Panel>
  );
}

function History({ seller, preview }: { seller?: SellerLanaya; preview?: InvitationPreview }) {
  const t = useTranslations("lanaya.seller.history");
  const tf = useTranslations("lanaya.seller.fallback");
  const { dateTime } = useLanayaDates();
  const entries: { key: string; title: string; body: string; at: string | null }[] = [];
  for (const store of seller?.stores ?? []) {
    if (store.introduced_by) {
      entries.push({
        key: store.id,
        title: t("introducedTitle"),
        body: t("introducedBody", { store: store.name, name: store.introduced_by.name ?? tf("a") }),
        at: store.introduced_by.accepted_at,
      });
    }
  }
  for (const store of seller?.stores ?? []) {
    if (store.assignment) {
      entries.push({ key: `assignment-${store.assignment.id}`, title: t("assignedTitle"), body: t("assignedBody", { name: store.assignment.lanabaga?.name ?? tf("aCapital"), store: store.name }), at: store.assignment.accepted_at });
    }
    if (store.proposal) {
      entries.push({ key: `proposal-${store.proposal.id}`, title: t("proposedTitle"), body: t("proposedBody", { name: store.proposal.lanabaga?.name ?? tf("aCapital"), store: store.name }), at: store.proposal.proposed_at });
    }
  }
  entries.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  if (preview) {
    entries.unshift({ key: "preview", title: t("invitedTitle"), body: t("invitedBody", { name: preview.lanabaga.name ?? tf("aCapital") }), at: null });
  }

  if (entries.length === 0) return <p className="text-body text-foreground-muted">{t("none")}</p>;

  return (
    <ol className="flex flex-col">
      {entries.map((entry, index) => (
        <li key={entry.key} className="relative flex gap-3 pb-4 last:pb-0">
          <span className="relative mt-1.5 size-2.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
          {index < entries.length - 1 && <span className="absolute top-4 bottom-0 left-[0.3rem] w-px bg-border" aria-hidden="true" />}
          <div className="min-w-0 flex-1">
            <p className="text-body font-medium text-foreground">{entry.title}</p>
            <p className="text-label font-normal text-foreground-muted">{entry.body}</p>
          </div>
          {entry.at && <span className="shrink-0 text-meta text-foreground-muted">{dateTime(entry.at)}</span>}
        </li>
      ))}
    </ol>
  );
}

export function SellerLanayaLoading() {
  const t = useTranslations("lanaya.seller");
  return (
    <LanayaPage aria-busy>
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-44 rounded-panel" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-panel" />
        <Skeleton className="h-64 rounded-panel" />
      </div>
    </LanayaPage>
  );
}
