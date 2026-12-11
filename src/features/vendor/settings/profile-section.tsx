"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, Copy, ExternalLink, Facebook, Globe, Instagram, MessageCircle, Store } from "@/components/icons";
import { Alert, Button, FormField, Input, Select, Switch, Textarea } from "@/design-system";
import { env } from "@/lib/env";
import { CountedTextarea, ImageField, PhoneInput, SettingsForm, SettingsGroup, describeSettingsFailure, useDraft } from "@/features/settings";
import { saveContact, saveIdentity, saveOwner, saveShowSocial, uploadStorePicture, type SocialNetwork, type VendorSettingsModel } from "./api";
import { useStoreCategoryOptions, vendorSettingsKeys } from "./hooks";

// "Mon profil" of the seller, after frame 1 of the V9 mock-up: the
// shop on the left (pictures, name, category, description), the
// contact on the right (who runs it, how to reach it, where it is),
// then the address of the shop on the marketplace and its links.
//
// Four calls of the server stand behind this one form (identity,
// contact, owner, display of the links). Only the parts that changed
// are sent, one after the other; when one is refused the others stay
// saved and the form says exactly which part was not.

interface ProfileValues {
  name: string;
  category: string;
  description: string;
  slug: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  whatsapp: string;
  facebook: string;
  instagram: string;
  website: string;
  showSocial: boolean;
}

type Part = "identity" | "contact" | "owner" | "links";

// Label of a part: `vendor.settings.profile.parts.<part>`.
const PARTS: Record<Part, { keys: (keyof ProfileValues)[] }> = {
  identity: { keys: ["name", "category", "description", "slug"] },
  contact: { keys: ["phone", "email", "street", "city", "whatsapp", "facebook", "instagram", "website"] },
  owner: { keys: ["firstName", "lastName"] },
  links: { keys: ["showSocial"] },
};

/** The server's field names → the form's. */
const SERVER_FIELDS: Record<string, keyof ProfileValues> = {
  storeName: "name",
  slug: "slug",
  description: "description",
  storeType: "category",
  email: "email",
  phone: "phone",
  "address.street": "street",
  "address.city": "city",
  "socials.whatsapp": "whatsapp",
  "socials.facebook": "facebook",
  "socials.instagram": "instagram",
  "socials.website": "website",
  firstName: "firstName",
  lastName: "lastName",
};

// `label` and `placeholder`: literal text (brands, formats), or `{ key }` of `vendor.settings.profile`.
const SOCIAL_FIELDS: { key: SocialNetwork; label: string | { key: "website" }; icon: typeof Globe; placeholder: string | { key: "facebookPlaceholder" | "instagramPlaceholder" } }[] = [
  { key: "whatsapp", label: "WhatsApp", icon: MessageCircle, placeholder: "+226 70 00 00 00" },
  { key: "facebook", label: "Facebook", icon: Facebook, placeholder: { key: "facebookPlaceholder" } },
  { key: "instagram", label: "Instagram", icon: Instagram, placeholder: { key: "instagramPlaceholder" } },
  { key: "website", label: { key: "website" }, icon: Globe, placeholder: "https://…" },
];

function toValues(model: VendorSettingsModel): ProfileValues {
  return {
    name: model.shop.name,
    category: model.shop.category,
    description: model.shop.description,
    slug: model.shop.slug,
    firstName: model.owner.firstName,
    lastName: model.owner.lastName,
    phone: model.contact.phone,
    email: model.contact.email,
    street: model.contact.street,
    city: model.contact.city,
    ...model.socials,
    showSocial: model.showSocialOnShop,
  };
}

type ProfileError = "name" | "category" | "slug" | "phone" | "phoneInvalid" | "email" | "emailInvalid" | "website";

/** Field → key of `vendor.settings.profile.errors`. */
function validate(values: ProfileValues, categoriesOffered: boolean): Record<string, ProfileError> {
  const errors: Record<string, ProfileError> = {};
  if (values.name.trim().length < 2) errors.name = "name";
  // Asked only when there is one to choose: the server does not require it.
  if (!values.category && categoriesOffered) errors.category = "category";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug)) errors.slug = "slug";
  if (!values.phone.trim()) errors.phone = "phone";
  else if (!/^\+?[0-9 ().-]{6,30}$/.test(values.phone.trim())) errors.phone = "phoneInvalid";
  if (!values.email.trim()) errors.email = "email";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = "emailInvalid";
  if (values.website && !/^(https?:\/\/)?[^\s/$.?#].[^\s]*$/i.test(values.website)) errors.website = "website";
  return errors;
}

export function ProfileSection({ model }: { model: VendorSettingsModel }) {
  const t = useTranslations("vendor.settings.profile");
  const client = useQueryClient();
  const draft = useDraft(toValues(model), "vendor-profile");
  const categories = useStoreCategoryOptions();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "warning" | "danger"; title: string; body: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const lock = useRef(false);
  const { values, set, errors } = draft;

  const storeUrl = `${env.NEXT_PUBLIC_MARKETPLACE_URL.replace(/\/+$/, "")}/store/${model.shop.slug}`;
  const refresh = () => client.invalidateQueries({ queryKey: vendorSettingsKeys.settings(), exact: true });

  const submit = async () => {
    if (lock.current) return;
    const local = Object.fromEntries(Object.entries(validate(values, (categories.data ?? []).length > 0)).map(([field, key]) => [field, t(`errors.${key}`)]));
    draft.setErrors(local);
    setNotice(null);
    if (Object.keys(local).length > 0) {
      toast.error(t("fixErrors"));
      return;
    }
    const todo = (Object.keys(PARTS) as Part[]).filter((part) => PARTS[part].keys.some((key) => draft.changed.includes(key)));
    if (todo.length === 0) return;

    lock.current = true;
    setSaving(true);
    const saved: Part[] = [];
    const failed: { part: Part; message: string }[] = [];
    const fieldErrors: Record<string, string> = {};
    for (const part of todo) {
      try {
        if (part === "identity") await saveIdentity(values);
        if (part === "contact") await saveContact(values, { whatsapp: values.whatsapp, facebook: values.facebook, instagram: values.instagram, website: values.website });
        if (part === "owner") await saveOwner(values);
        if (part === "links") await saveShowSocial(values.showSocial);
        saved.push(part);
        draft.commit(PARTS[part].keys);
      } catch (error) {
        const failure = describeSettingsFailure(error);
        for (const [field, message] of Object.entries(failure.fields)) {
          const mapped = SERVER_FIELDS[field];
          if (mapped) fieldErrors[mapped] = message;
        }
        failed.push({ part, message: failure.message });
        // A lost session or connection: the next parts would fail the same way.
        if (failure.kind === "unauthorized" || failure.kind === "network") break;
      }
    }
    draft.setErrors(fieldErrors);
    lock.current = false;
    setSaving(false);
    if (saved.length > 0) void refresh();

    const notSent = todo.filter((part) => !saved.includes(part) && !failed.some((f) => f.part === part));
    if (failed.length === 0) {
      toast.success(t("saved"));
      return;
    }
    const label = (part: Part) => t(`parts.${part}`);
    const savedText = saved.length > 0 ? t("notice.saved", { parts: saved.map(label).join(", ") }) : null;
    const failedText = t("notice.failed", { parts: failed.map((f) => t("notice.failedItem", { part: label(f.part), message: f.message })).join(" ") });
    const pendingText = notSent.length > 0 ? t("notice.pending", { parts: notSent.map(label).join(", ") }) : null;
    setNotice({
      tone: saved.length > 0 ? "warning" : "danger",
      title: saved.length > 0 ? t("notice.partialTitle") : t("notice.nothingTitle"),
      body: [savedText, failedText, pendingText, t("notice.kept")].filter(Boolean).join(" "),
    });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(storeUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("copyFailed"));
    }
  };

  const initials = (model.shop.name || "S")
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

  const uploadWording = { network: t("upload.network"), rejected: t("upload.rejected"), throttled: t("upload.throttled"), failed: t("upload.failed") };

  return (
    <SettingsForm
      title={t("title")}
      description={t("subtitle")}
      dirty={draft.dirty}
      saving={saving}
      onSubmit={submit}
      onReset={() => {
        draft.reset();
        setNotice(null);
      }}
      notice={notice && <Alert tone={notice.tone} title={notice.title}>{notice.body}</Alert>}
    >
      <div className="grid min-w-0 gap-8 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <SettingsGroup title={t("shopGroup")}>
          <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
            <ImageField
              label={t("logo")}
              url={model.shop.logoUrl}
              placeholder={<span className="text-section-title font-bold text-foreground">{initials}</span>}
              maxBytes={2 * 1024 * 1024}
              hint={t("logoHint")}
              buttonLabel={t("changeLogo")}
              onUpload={async (file) => {
                await uploadStorePicture("logo", file, uploadWording);
                await refresh();
                toast.success(t("logoSaved"));
              }}
            />
            <ImageField
              label={t("cover")}
              url={model.shop.coverUrl}
              placeholder={<Store className="size-6 text-foreground-subtle" aria-hidden="true" />}
              shape="banner"
              maxBytes={5 * 1024 * 1024}
              hint={t("coverHint")}
              buttonLabel={t("changeCover")}
              onUpload={async (file) => {
                await uploadStorePicture("cover", file, uploadWording);
                await refresh();
                toast.success(t("coverSaved"));
              }}
            />
          </div>
          <FormField label={t("name")} required error={errors.name}>
            <Input value={values.name} onChange={(event) => set("name", event.target.value)} maxLength={255} autoComplete="organization" />
          </FormField>
          <FormField label={t("category")} required={(categories.data ?? []).length > 0} error={errors.category} hint={categories.isError ? t("categoriesFailed") : undefined}>
            <Select
              value={values.category}
              onChange={(event) => set("category", event.target.value)}
              placeholder={categories.isPending ? t("loadingOptions") : t("chooseCategory")}
              options={[
                ...(categories.data ?? []).map((category) => ({ value: category.name, label: category.name })),
                // The current one stays selectable even if the list is not there.
                ...(values.category && !(categories.data ?? []).some((category) => category.name === values.category) ? [{ value: values.category, label: values.category }] : []),
              ]}
            />
          </FormField>
          <FormField label={t("description")} error={errors.description} hint={t("descriptionHint")}>
            <CountedTextarea value={values.description} onChange={(event) => set("description", event.target.value)} maxLength={2000} rows={4} />
          </FormField>
        </SettingsGroup>

        <SettingsGroup title={t("contactGroup")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("firstName")} error={errors.firstName}>
              <Input value={values.firstName} onChange={(event) => set("firstName", event.target.value)} autoComplete="given-name" maxLength={100} />
            </FormField>
            <FormField label={t("lastName")} error={errors.lastName}>
              <Input value={values.lastName} onChange={(event) => set("lastName", event.target.value)} autoComplete="family-name" maxLength={100} />
            </FormField>
          </div>
          <FormField label={t("phone")} required error={errors.phone} hint={t("phoneHint")}>
            <PhoneInput value={values.phone} onChange={(event) => set("phone", event.target.value)} maxLength={30} />
          </FormField>
          <FormField label={t("email")} required error={errors.email} hint={t("emailHint", { email: model.owner.loginEmail || t("emailNotProvided") })}>
            <Input type="email" value={values.email} onChange={(event) => set("email", event.target.value)} autoComplete="email" maxLength={255} />
          </FormField>
          <FormField label={t("address")} error={errors.street} hint={t("addressHint")}>
            <Textarea value={values.street} onChange={(event) => set("street", event.target.value)} rows={2} maxLength={500} autoComplete="street-address" />
          </FormField>
          <FormField label={t("city")} error={errors.city}>
            <Input value={values.city} onChange={(event) => set("city", event.target.value)} maxLength={100} autoComplete="address-level2" />
          </FormField>
        </SettingsGroup>
      </div>

      <div className="border-t border-border pt-6">
        <div className="grid min-w-0 gap-8 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <SettingsGroup title={t("urlGroup")} description={t("urlDescription")}>
            <FormField label={t("slug")} error={errors.slug}>
              <Input value={values.slug} onChange={(event) => set("slug", event.target.value.toLowerCase())} maxLength={255} spellCheck={false} autoCapitalize="none" />
            </FormField>
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 truncate text-meta text-foreground-muted tabular-nums">{storeUrl}</span>
              <Button type="button" variant="quiet" size="compact" icon={copied ? Check : Copy} onClick={copyLink}>
                {copied ? t("copied") : t("copy")}
              </Button>
              <Button asChild variant="quiet" size="compact" icon={ExternalLink}>
                <a href={storeUrl} target="_blank" rel="noreferrer">
                  {t("viewShop")}
                </a>
              </Button>
            </div>
          </SettingsGroup>

          <SettingsGroup title={t("socialGroup")} description={t("socialDescription")}>
            <div className="grid gap-4 sm:grid-cols-2">
              {SOCIAL_FIELDS.map((field) => (
                <FormField key={field.key} label={typeof field.label === "string" ? field.label : t(field.label.key)} error={errors[field.key]}>
                  <Input leadingIcon={field.icon} value={values[field.key]} onChange={(event) => set(field.key, event.target.value)} placeholder={typeof field.placeholder === "string" ? field.placeholder : t(field.placeholder.key)} maxLength={500} spellCheck={false} autoCapitalize="none" />
                </FormField>
              ))}
            </div>
            <div className="flex items-center justify-between gap-3 rounded-control border border-border px-3 py-2.5">
              <span id="show-social" className="text-body text-foreground">
                {t("showSocial")}
              </span>
              <Switch checked={values.showSocial} onCheckedChange={(checked) => set("showSocial", checked)} aria-labelledby="show-social" />
            </div>
          </SettingsGroup>
        </div>
      </div>
    </SettingsForm>
  );
}
