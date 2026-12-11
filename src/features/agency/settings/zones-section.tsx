"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Info, MapPinned, MoreHorizontal, Pause, Pencil, Play, Plus, Trash2 } from "@/components/icons";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  EmptyState,
  DialogContent,
  DropdownMenu,
  DropdownMenuItem,
  ErrorState,
  FormField,
  IconButton,
  Input,
  Select,
  Skeleton,
  Switch,
  formatMoneyFromFrancs,
  asFrancs,
} from "@/design-system";
import { MAP_AREA_ZOOM } from "@/lib/map-tiles";
import { StaticMap } from "@/features/agency/components/static-map";
import { SettingsPanel, describeSettingsFailure } from "@/features/settings";
import { createZone, fetchAgencyZones, fetchZoneCatalog, removeZone, updateZone, type AgencyZone, type ZoneDraft } from "./api";

// "Zones de couverture", frames 6 and 7 of the V9 mock-up: where the agency
// delivers and at what price. The checkout reads exactly this: a zone the
// agency pauses is no longer offered by it, a price is charged as it is.
//
// - Prices are whole francs; the server refuses 0 (shown as free delivery),
//   decimals and anything above its ceiling, and the form says so first.
// - Pausing a zone pauses the agency's offer only: the zone is shared with
//   the other agencies that serve it. SUGU may close a zone itself; the
//   table then says so instead of "Actif".
// - The map places a zone where its geometry says, or at the town its name
//   starts with, said to be approximate. It never draws an area it does
//   not know.

type ZonesT = ReturnType<typeof useTranslations<"agency.settings.zones">>;

/** The delays offered, as the server stores them (in French), each with its label `zones.delays.<key>`. */
const DELAYS = [
  { value: "Le jour même", key: "sameDay" },
  { value: "24 h", key: "h24" },
  { value: "1–2 jours", key: "d1to2" },
  { value: "2–3 jours", key: "d2to3" },
  { value: "3–5 jours", key: "d3to5" },
] as const;

/** A delay in the language of the screen when it is one of ours; as typed otherwise. */
function delayLabel(value: string, t: ZonesT): string {
  const known = DELAYS.find((delay) => delay.value === value);
  return known ? t(`delays.${known.key}`) : value;
}

function statusOf(zone: AgencyZone, t: ZonesT): { label: string; tone: "success" | "neutral" | "warning" } {
  if (!zone.zoneActive) return { label: t("closed"), tone: "warning" };
  return zone.enabled ? { label: t("active"), tone: "success" } : { label: t("paused"), tone: "neutral" };
}

type Editing = { mode: "create" } | { mode: "edit"; zone: AgencyZone };

export function ZonesSection({ agencyId }: { agencyId: string }) {
  const t = useTranslations("agency.settings.zones");
  const client = useQueryClient();
  const key = ["agency", agencyId, "zones"] as const;
  const zones = useQuery({ queryKey: key, queryFn: () => fetchAgencyZones(agencyId), staleTime: 15_000 });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<AgencyZone | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: key });

  const toggle = useMutation({
    mutationFn: (zone: AgencyZone) => updateZone(agencyId, zone.id, { enabled: !zone.enabled }),
    onSuccess: async (_data, zone) => {
      toast.success(zone.enabled ? t("pausedDone", { name: zone.name }) : t("resumedDone", { name: zone.name }));
      await refresh();
    },
    onError: (error) => toast.error(describeSettingsFailure(error, { not_found: t("notServed") }).message),
  });

  const list = zones.data?.zones ?? [];
  const placed = list.filter((zone) => zone.position);

  const actions = (zone: AgencyZone) => (
    <DropdownMenu trigger={<IconButton icon={MoreHorizontal} label={t("actionsFor", { name: zone.name })} size="compact" variant="quiet" />}>
      <DropdownMenuItem icon={Pencil} onSelect={() => setEditing({ mode: "edit", zone })}>
        {t("edit")}
      </DropdownMenuItem>
      <DropdownMenuItem icon={zone.enabled ? Pause : Play} onSelect={() => toggle.mutate(zone)}>
        {zone.enabled ? t("pause") : t("resume")}
      </DropdownMenuItem>
      <DropdownMenuItem icon={Trash2} tone="danger" onSelect={() => setRemoving(zone)}>
        {t("remove")}
      </DropdownMenuItem>
    </DropdownMenu>
  );


  return (
    <SettingsPanel
      primary
      title={t("title")}
      description={t("description")}
      action={
        <Button variant="primary" icon={Plus} onClick={() => setEditing({ mode: "create" })} className="w-full sm:w-auto">
          {t("add")}
        </Button>
      }
    >
      {zones.isPending ? (
        <Skeleton className="h-64 w-full rounded-panel" />
      ) : zones.isError ? (
        <ErrorState title={t("unavailable")} description={describeSettingsFailure(zones.error).message} onRetry={() => zones.refetch()} retrying={zones.isFetching} />
      ) : (
        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.5fr)]">
          <ZonesMap zones={placed} total={list.length} />
          <div className="flex min-w-0 flex-col gap-3">
            {list.length === 0 ? (
              <EmptyState icon={MapPinned} title={t("emptyTitle")} description={t("emptyDescription")} />
            ) : (
              <>
                {/* A table from 768px, as in the mock-up; one card per zone on a phone. */}
                <div className="hidden overflow-hidden rounded-panel border border-border md:block">
                  <table className="w-full text-body">
                    <caption className="sr-only">{t("caption")}</caption>
                    <thead className="bg-surface-subtle text-left text-label text-foreground-muted">
                      <tr>
                        <th scope="col" className="px-4 py-2.5 font-medium">{t("zone")}</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-medium">{t("rate")}</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">{t("delay")}</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">{t("status")}</th>
                        <th scope="col" className="w-12 px-3 py-2.5 text-right font-medium">
                          <span className="sr-only">{t("actions")}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {list.map((zone) => {
                        const status = statusOf(zone, t);
                        return (
                          <tr key={zone.id}>
                            <th scope="row" className="px-4 py-3 text-left font-medium text-foreground">{zone.name}</th>
                            <td className="px-3 py-3 text-right text-foreground tabular-nums">{formatMoneyFromFrancs(asFrancs(zone.tarif), { currency: false })}</td>
                            <td className="px-3 py-3 whitespace-nowrap text-foreground-muted">{zone.delay ? delayLabel(zone.delay, t) : "—"}</td>
                            <td className="px-3 py-3">
                              <Badge tone={status.tone}>{status.label}</Badge>
                            </td>
                            <td className="px-3 py-2 text-right">{actions(zone)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-panel border border-border md:hidden">
                  {list.map((zone) => {
                    const status = statusOf(zone, t);
                    return (
                      <li key={zone.id} className="flex items-center gap-3 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-body font-medium text-foreground">{zone.name}</p>
                          <p className="text-meta text-foreground-muted tabular-nums">
                            {formatMoneyFromFrancs(asFrancs(zone.tarif))} · {zone.delay ? delayLabel(zone.delay, t) : t("noDelay")}
                          </p>
                        </div>
                        <Badge tone={status.tone}>{status.label}</Badge>
                        {actions(zone)}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            <Alert tone="info" title={t("checkoutTitle")}>
              {t("checkout")}
            </Alert>
          </div>
        </div>
      )}

      {editing && (
        <ZoneDialog
          agencyId={agencyId}
          editing={editing}
          maxTarif={zones.data?.maxTarif ?? 1_000_000}
          onClose={() => setEditing(null)}
          onSaved={async (message) => {
            toast.success(message);
            setEditing(null);
            await refresh();
          }}
        />
      )}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("removeTitle", { name: removing?.name ?? t("theZone") })}
        description={t("removeDescription")}
        confirmLabel={t("remove")}
        confirmIcon={Trash2}
        tone="danger"
        onConfirm={async () => {
          if (!removing) return;
          try {
            await removeZone(agencyId, removing.id);
            toast.success(t("removed", { name: removing.name }));
          } catch (error) {
            toast.error(describeSettingsFailure(error, { not_found: t("alreadyGone") }).message);
          } finally {
            await refresh();
          }
        }}
      />
    </SettingsPanel>
  );
}

function ZonesMap({ zones, total }: { zones: AgencyZone[]; total: number }) {
  const t = useTranslations("agency.settings.zones");
  if (zones.length === 0) {
    return (
      <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-panel border border-dashed border-border-strong p-6 text-center">
        <MapPinned className="size-6 text-foreground-subtle" aria-hidden="true" />
        <p className="text-meta text-foreground-muted">
          {total === 0 ? t("mapEmpty") : t("mapNoPosition")}
        </p>
      </div>
    );
  }
  const lat = zones.reduce((sum, zone) => sum + zone.position!.lat, 0) / zones.length;
  const lng = zones.reduce((sum, zone) => sum + zone.position!.lng, 0) / zones.length;
  const pin = (zone: AgencyZone) => (
    <span className="flex flex-col items-center gap-1">
      <span className={zone.atCheckout ? "size-3.5 rounded-pill border-2 border-white bg-brand shadow-raised" : "size-3.5 rounded-pill border-2 border-white bg-foreground-subtle shadow-raised"} />
      <span className="rounded-compact bg-surface/95 px-1.5 py-0.5 text-meta font-medium whitespace-nowrap text-foreground shadow-raised">{zone.name}</span>
    </span>
  );
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <StaticMap
        lat={lat}
        lng={lng}
        zoom={MAP_AREA_ZOOM}
        label={t("mapLabel", { names: zones.map((zone) => zone.name).join(", ") })}
        marker={null}
        others={zones.map((zone) => ({ lat: zone.position!.lat, lng: zone.position!.lng, marker: pin(zone) }))}
        className="h-64 xl:h-80"
      />
      <figcaption className="flex items-start gap-1.5 text-meta text-foreground-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {t("approximate")}
        {zones.length < total ? t("withoutPosition", { count: total - zones.length }) : ""}.
      </figcaption>
    </figure>
  );
}

interface ZoneDialogProps {
  agencyId: string;
  editing: Editing;
  maxTarif: number;
  onClose: () => void;
  onSaved: (message: string) => void | Promise<void>;
}

function ZoneDialog({ agencyId, editing, maxTarif, onClose, onSaved }: ZoneDialogProps) {
  const t = useTranslations("agency.settings.zones");
  const listId = useId();
  const zone = editing.mode === "edit" ? editing.zone : null;
  const [values, setValues] = useState({
    name: zone?.name ?? "",
    tarif: zone ? String(zone.tarif) : "",
    delay: zone?.delay ?? "1–2 jours",
    enabled: zone?.enabled ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const catalog = useQuery({
    queryKey: ["agency", agencyId, "zones", "catalog"],
    queryFn: () => fetchZoneCatalog(agencyId),
    enabled: editing.mode === "create",
    staleTime: 60_000,
  });

  const set = (key: keyof typeof values, value: string | boolean) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (lock.current) return;
    const local: Record<string, string> = {};
    const name = values.name.trim().replace(/\s+/g, " ");
    const tarif = values.tarif.replace(/[\s  ]/g, "");
    if (!zone && name.length < 2) local.name = t("nameRequired");
    if (!/^\d+$/.test(tarif)) local.tarif = t("rateInteger");
    else if (Number(tarif) < 1) local.tarif = t("rateMin");
    else if (Number(tarif) > maxTarif) local.tarif = t("rateMax", { amount: formatMoneyFromFrancs(asFrancs(maxTarif)) });
    if (!values.delay.trim()) local.delay = t("delayRequired");
    setErrors(local);
    if (Object.values(local).some(Boolean)) return;

    lock.current = true;
    setSaving(true);
    const draft: ZoneDraft = { name, tarif: Number(tarif), delay: values.delay.trim(), enabled: values.enabled };
    try {
      if (zone) {
        const change: Partial<Omit<ZoneDraft, "name">> = {};
        if (draft.tarif !== zone.tarif) change.tarif = draft.tarif;
        if (draft.delay !== zone.delay) change.delay = draft.delay;
        if (draft.enabled !== zone.enabled) change.enabled = draft.enabled;
        if (Object.keys(change).length === 0) {
          onClose();
          return;
        }
        await updateZone(agencyId, zone.id, change);
        await onSaved(t("updated", { name: zone.name }));
      } else {
        await createZone(agencyId, draft);
        await onSaved(t("added", { name }));
      }
    } catch (error) {
      const failure = describeSettingsFailure(error);
      const fields = { ...failure.fields };
      if (failure.kind === "conflict") fields.name = failure.message;
      setErrors(fields);
      if (Object.keys(fields).length === 0) toast.error(failure.message);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={zone ? t("editTitle", { name: zone.name }) : t("addTitle")}
        description={zone ? t("editDescription") : t("addDescription")}
      >
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {!zone && (
            <FormField label={t("zone")} required error={errors.name} hint={t("zoneHint")}>
              <Input value={values.name} onChange={(event) => set("name", event.target.value)} list={listId} maxLength={100} autoComplete="off" />
            </FormField>
          )}
          {!zone && (
            <datalist id={listId}>
              {(catalog.data ?? []).map((option) => (
                <option key={option.id} value={option.name} />
              ))}
            </datalist>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("rateField")} required error={errors.tarif}>
              <Input value={values.tarif} onChange={(event) => set("tarif", event.target.value)} inputMode="numeric" suffix="FCFA" className="tabular-nums" />
            </FormField>
            <FormField label={t("delay")} required error={errors.delay}>
              <Select
                value={values.delay}
                onChange={(event) => set("delay", event.target.value)}
                options={[
                  ...DELAYS.map((delay) => ({ value: delay.value as string, label: t(`delays.${delay.key}`) })),
                  ...(DELAYS.some((delay) => delay.value === values.delay) ? [] : [{ value: values.delay, label: values.delay }]),
                ]}
              />
            </FormField>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-control border border-border px-3 py-2.5">
            <span id={`${listId}-enabled`} className="text-body text-foreground">
              {t("offer")}
            </span>
            <Switch checked={values.enabled} onCheckedChange={(checked) => set("enabled", checked)} aria-labelledby={`${listId}-enabled`} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button type="submit" variant="primary" icon={zone ? Pencil : Plus} loading={saving}>
              {zone ? t("save") : t("addConfirm")}

            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
