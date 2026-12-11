"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CreditCard, MoreHorizontal, Pencil, Plus, ShieldCheck, Star, Trash2 } from "@/components/icons";
import { Alert, Badge, Button, Checkbox, ConfirmDialog, Dialog, DialogContent, DropdownMenu, DropdownMenuItem, EmptyState, ErrorState, FormField, IconButton, Input, Radio, RadioGroup, Select, Skeleton, StatusBadge } from "@/design-system";
import { useOneAtATime } from "@/features/agency/single-flight";
import { canEditMethods, type FinanceProfile } from "../api";
import type { MethodDraft, MethodKind, PayoutMethod } from "../contract";
import { useFinanceScope, useMethodCommand, useMethods, useSummary } from "../hooks";
import { FINANCE_SPACES, financePaths, spaceWording } from "../spaces";
import { describeFinanceFailure, isForbidden, methodKindLabel, methodName } from "../wording";
import { FinanceHeader, FinancePage, MethodIdentity, useReturnFocus } from "./bits";

// The accounts withdrawals are sent to, after the mock-up: a card a method,
// its menu, and the form that declares one.
//
// A method is declared here and verified by SUGU: the portal shows the state
// the server gives, and never makes a method usable itself. The numbers are
// masked by the server; the portal holds them only while they are typed.

type FormTarget = { mode: "create" } | { mode: "edit"; method: PayoutMethod };

export function FinanceMethods({ profile }: { profile: FinanceProfile }) {
  const space = FINANCE_SPACES[profile];
  const paths = financePaths(space);
  const scope = useFinanceScope(profile);
  const methods = useMethods(scope);
  const summary = useSummary(scope);
  const command = useMethodCommand(scope);
  const t = useTranslations("finance");

  const [form, setForm] = useState<FormTarget | null>(null);
  const [removing, setRemoving] = useState<PayoutMethod | null>(null);
  const focus = useReturnFocus();
  const openForm = (target: FormTarget) => {
    focus.remember();
    setForm(target);
  };
  const closeForm = () => {
    setForm(null);
    focus.restore();
  };
  const editable = scope ? canEditMethods(scope) : false;
  const back = { label: t("common.back", { title: spaceWording(profile, t).title }), href: paths.overview };

  // `?ajouter=1` (from the settings): open the form once the list is there.
  const router = useRouter();
  const pathname = usePathname();
  const wantsNew = useSearchParams().get("ajouter") === "1";
  const [newHandled, setNewHandled] = useState(false);
  if (wantsNew && methods.data && !newHandled) {
    setNewHandled(true);
    if (editable) setForm({ mode: "create" });
  }
  useEffect(() => {
    // The form is open: the address forgets the request, so that a reload does not reopen it.
    if (wantsNew && newHandled) router.replace(pathname, { scroll: false });
  }, [wantsNew, newHandled, router, pathname]);

  const makeDefault = useOneAtATime(async (method: PayoutMethod) => {
    try {
      await command.mutateAsync({ type: "set_default", id: method.id });
      toast.success(t("methods.madeDefault", { label: methodName(method, t) }));
    } catch (error) {
      toast.error(describeFinanceFailure(error, t).message);
    }
  });

  const remove = async () => {
    if (!removing) return;
    try {
      await command.mutateAsync({ type: "delete", id: removing.id });
      toast.success(t("methods.deleted"));
      setRemoving(null);
    } catch (error) {
      toast.error(describeFinanceFailure(error, t).message);
      setRemoving(null);
    }
  };

  const failed = methods.isError && !methods.data;

  return (
    <FinancePage narrow>
      <FinanceHeader
        title={t("methods.title")}
        back={back}
        actions={
          !failed && (
            <Button variant="primary" size="compact" icon={Plus} onClick={() => openForm({ mode: "create" })}>
              {t("methods.add")}
            </Button>
          )
        }
      />

      {!methods.data && !methods.isError ? (
        <div className="flex flex-col gap-3" aria-busy>
          <p role="status" className="sr-only">
            {t("methods.loading")}
          </p>
          {Array.from({ length: 2 }, (_, index) => (
            <Skeleton key={index} className="h-[4.5rem] rounded-panel" />
          ))}
        </div>
      ) : failed ? (
        isForbidden(methods.error) ? (
          <Alert tone="warning" title={t("common.restricted")}>
            {describeFinanceFailure(methods.error, t).message}
          </Alert>
        ) : (
          // An outage is not "no method": it is said, with a way to ask again.
          <ErrorState title={t("common.methodsUnavailable")} description={describeFinanceFailure(methods.error, t).message} onRetry={() => methods.refetch()} retrying={methods.isFetching} />
        )
      ) : methods.data && methods.data.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title={t("methods.emptyTitle")}
          description={t("methods.emptyText")}
          action={
            <Button variant="primary" icon={Plus} onClick={() => openForm({ mode: "create" })}>
              {t("methods.addMethod")}
            </Button>
          }
        />
      ) : (
        <ul aria-label={t("methods.listLabel")} className="flex flex-col gap-3">
          {methods.data?.map((method) => (
            <li key={method.id} className="flex items-center gap-2 rounded-panel border border-border bg-surface p-3">
              <MethodIdentity method={method}>
                {method.isDefault && (
                  <Badge tone="success" icon={Star}>
                    {t("common.defaultBadge")}
                  </Badge>
                )}
                {/* Said only when it is not usable: a verified method needs no label. */}
                {method.state !== "verified" && <StatusBadge domain="payoutMethod" code={method.state} />}
              </MethodIdentity>
              <DropdownMenu trigger={<IconButton icon={MoreHorizontal} label={t("methods.actionsFor", { name: `${methodName(method, t)} ${method.account ?? ""}`.trim() })} size="compact" />}>
                {!method.isDefault && (
                  <DropdownMenuItem icon={Star} onSelect={() => makeDefault(method)}>
                    {t("methods.setDefault")}
                  </DropdownMenuItem>
                )}
                {editable && (
                  <DropdownMenuItem icon={Pencil} onSelect={() => setForm({ mode: "edit", method })}>
                    {t("methods.edit")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem icon={Trash2} tone="danger" onSelect={() => setRemoving(method)}>
                  {t("methods.delete")}
                </DropdownMenuItem>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      )}

      <p className="flex items-start gap-3 rounded-panel border border-border bg-surface-subtle p-4 text-label font-normal text-foreground-muted">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success-icon" aria-hidden="true" />
        <span>{t("methods.privacy")}</span>
      </p>

      <Dialog open={form !== null} onOpenChange={(open) => !open && closeForm()}>
        {form && scope && (
          <MethodForm
            target={form}
            providers={summary.data?.mobileMoneyProviders ?? []}
            providersState={summary.isError && !summary.data ? "error" : summary.data ? "ready" : "loading"}
            onClose={closeForm}
            onSubmit={(draft) => command.mutateAsync(form.mode === "edit" ? { type: "update", id: form.method.id, draft } : { type: "create", draft })}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("methods.deleteTitle")}
        description={removing ? t("methods.deleteText", { name: `${methodName(removing, t)} ${removing.account ?? ""}`.trim() }) : null}
        confirmLabel={t("methods.delete")}
        confirmIcon={Trash2}
        tone="danger"
        onConfirm={remove}
      />
    </FinancePage>
  );
}

// ── Form ────────────────────────────────────────────────────

/** What Laravel accepts: `StoreDeliveryPayoutSettingRequest` and `CreatePayoutSettingRequest`. */
const E164 = /^\+[1-9]\d{6,14}$/;
const IBAN = /^[A-Z]{2}\d{2}[A-Z0-9]{4,30}$/;

/** Fields of the server's 422, by the name of the field of the form. */
const FIELD_OF: Record<string, string> = {
  mm_provider: "provider",
  mm_msisdn_e164: "phone",
  mm_account_name: "holder",
  account_holder_name: "holder",
  bank_name: "bank",
  account_number: "accountNumber",
  iban: "iban",
};

function MethodForm({
  target,
  providers,
  providersState,
  onClose,
  onSubmit,
}: {
  target: FormTarget;
  providers: Array<{ code: string; label: string }>;
  providersState: "loading" | "error" | "ready";
  onClose: () => void;
  onSubmit: (draft: MethodDraft) => Promise<unknown>;
}) {
  const editing = target.mode === "edit" ? target.method : null;

  const [kind, setKind] = useState<MethodKind>(editing?.kind ?? "mobile_money");
  const [provider, setProvider] = useState(editing?.kind === "mobile_money" ? (editing.provider ?? "") : "");
  const [phone, setPhone] = useState("+226");
  const [holder, setHolder] = useState(editing?.holder ?? "");
  const [bank, setBank] = useState(editing?.kind === "bank" ? editing.label : "");
  const [accountNumber, setAccountNumber] = useState("");
  const [iban, setIban] = useState("");
  const [isDefault, setIsDefault] = useState(editing?.isDefault ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const t = useTranslations("finance");

  function validate(): { draft: MethodDraft | null; errors: Record<string, string> } {
    const found: Record<string, string> = {};
    if (holder.trim().length < 2) found.holder = t("methods.form.holderRequired");

    if (kind === "mobile_money") {
      const number = phone.replace(/[\s.-]/g, "");
      if (!provider) found.provider = t("methods.form.providerRequired");
      if (!E164.test(number)) found.phone = t("methods.form.phoneInvalid");
      return { draft: Object.keys(found).length ? null : { kind, provider, phone: number, holder, isDefault }, errors: found };
    }

    const compactIban = iban.replace(/\s+/g, "").toUpperCase();
    if (bank.trim().length < 2) found.bank = t("methods.form.bankRequired");
    if (!compactIban && !accountNumber.trim()) found.accountNumber = t("methods.form.accountRequired");
    if (compactIban && !IBAN.test(compactIban)) found.iban = t("methods.form.ibanInvalid");
    return { draft: Object.keys(found).length ? null : { kind, bank, holder, accountNumber, iban: compactIban, isDefault }, errors: found };
  }

  const submit = useOneAtATime(async () => {
    const checked = validate();
    setErrors(checked.errors);
    setFailure(null);
    if (!checked.draft) return;

    setSending(true);
    try {
      await onSubmit(checked.draft);
      toast.success(editing ? t("methods.form.updated") : t("methods.form.created"));
      onClose();
    } catch (error) {
      const described = describeFinanceFailure(error, t);
      const fields: Record<string, string> = {};
      for (const [field, message] of Object.entries(described.fields)) fields[FIELD_OF[field] ?? field] = message;
      setErrors(fields);
      setFailure(described.message);
    } finally {
      setSending(false);
    }
  });

  return (
    <DialogContent
      title={editing ? t("methods.form.editTitle") : t("methods.form.addTitle")}
      description={t("methods.form.description")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            {t("methods.form.cancel")}
          </Button>
          <Button variant="primary" loading={sending} onClick={() => submit()}>
            {editing ? t("methods.form.save") : t("methods.form.addSubmit")}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {failure && <Alert tone="danger" title={failure} />}

        {editing?.payable && (
          <Alert tone="warning" title={t("methods.form.verifiedTitle")}>
            {t("methods.form.verifiedText")}
          </Alert>
        )}

        <RadioGroup label={t("methods.form.kind")} value={kind} onValueChange={(value) => setKind(value as MethodKind)} required>
          <Radio value="mobile_money" label={methodKindLabel("mobile_money", t)} description={t("methods.form.mobileMoneyText")} />
          <Radio value="bank" label={methodKindLabel("bank", t)} description={t("methods.form.bankText")} />
        </RadioGroup>

        {kind === "mobile_money" ? (
          <>
            <FormField label={t("methods.form.provider")} required error={errors.provider} hint={providersState === "error" ? t("methods.form.providersFailed") : undefined}>
              <Select value={provider} onChange={(event) => setProvider(event.target.value)} placeholder={providersState === "loading" ? t("common.loading") : t("methods.form.chooseProvider")} options={providers.map((entry) => ({ value: entry.code, label: entry.label }))} disabled={providersState !== "ready"} />
            </FormField>
            <FormField label={t("methods.form.phone")} required error={errors.phone} hint={editing ? t("methods.form.phoneHintEdit") : t("methods.form.phoneHint")}>
              <Input type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+22670123456" />
            </FormField>
          </>
        ) : (
          <>
            <FormField label={t("methods.form.bank")} required error={errors.bank}>
              <Input value={bank} onChange={(event) => setBank(event.target.value)} autoComplete="off" placeholder={t("methods.form.bankPlaceholder")} />
            </FormField>
            <FormField label="IBAN" error={errors.iban} hint={t("methods.form.ibanHint")}>
              <Input value={iban} onChange={(event) => setIban(event.target.value)} autoComplete="off" autoCapitalize="characters" placeholder="BF42 …" />
            </FormField>
            <FormField label={t("methods.form.accountNumber")} error={errors.accountNumber}>
              <Input value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} autoComplete="off" inputMode="numeric" />
            </FormField>
          </>
        )}

        <FormField label={t("methods.form.holder")} required error={errors.holder} hint={t("methods.form.holderHint")}>
          <Input value={holder} onChange={(event) => setHolder(event.target.value)} autoComplete="off" />
        </FormField>

        <Checkbox checked={isDefault} onChange={(event) => setIsDefault(event.target.checked)} label={t("methods.form.useByDefault")} />

        {/* Enter in a field sends the form. */}
        <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
          {t("methods.form.send")}
        </button>
      </form>
    </DialogContent>
  );
}
