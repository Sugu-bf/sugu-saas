import { z } from "zod";
import { ApiError } from "@/lib/http/api-error";
import { API_PROXY_PREFIX, api, apiFetch } from "@/lib/http/client";
import { formatNumber } from "@/i18n/format";
import type { DriverT } from "../i18n";

// ============================================================
// The file of a courier — `GET courier/settings` (its `kyc` block)
// and `POST courier/settings/kyc/upload`.
//
// These routes stay open to a courier who cannot work yet: that is
// how the file gets completed. Whether the courier may take a
// mission is decided by the server alone (`courier.operational`).
// ============================================================

/** `CourierSettingsController::verificationOf`. */
export const VERIFICATION_STATES = ["approved", "incomplete", "pending", "rejected", "paused", "suspended"] as const;
export type VerificationState = (typeof VERIFICATION_STATES)[number];

export const DOCUMENT_TYPES = ["id_card", "driver_license", "vehicle_registration", "insurance"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** What a courier sends, in the words of the form (`kyc.documents.<type>` of the catalogue). */
export function documentLabel(type: DocumentType, t: DriverT): { title: string; hint: string } {
  return { title: t(`kyc.documents.${type}.title`), hint: t(`kyc.documents.${type}.hint`) };
}

export type DocumentStatus = "not_uploaded" | "pending" | "verified" | "rejected";

const text = z
  .string()
  .nullish()
  .transform((value) => (value && value.trim() !== "" ? value.trim() : null));

const documentSchema = z.object({
  id: z.string(),
  type: z.string(),
  // The name the agency and the sign-up use; `type` keeps the older one for the clients that read it.
  document_type: text,
  status: z.enum(["not_uploaded", "pending", "verified", "rejected"]).catch("pending"),
  file_name: text,
  uploaded_at: text,
  rejection_reason: text,
  required: z.boolean().catch(false),
  has_file: z.boolean().catch(false),
  file_available: z.boolean().catch(false),
  mime_type: text,
  file_size: z.coerce.number().nullish().catch(null),
});

const kycSchema = z.object({
  documents: z.array(documentSchema),
  verification: z.object({
    state: z.string(),
    can_deliver: z.boolean().catch(false),
    missing: z.array(z.string()).catch([]),
    rejection: z
      .object({ reason: text, at: text })
      .nullish()
      .transform((value) => value ?? null),
    suspended_until: text,
    verified_at: text,
    agency_name: text,
  }),
});

const profileSchema = z.object({
  first_name: text,
  last_name: text,
  email: text,
  phone: text,
  avatar_url: text,
});

const vehicleSchema = z.object({ type: text, brand: text, license_plate: text });

export interface KycDocument {
  /** Identifier of the record, once something was sent. */
  id: string | null;
  type: DocumentType;
  status: DocumentStatus;
  required: boolean;
  fileName: string | null;
  uploadedAt: string | null;
  rejectionReason: string | null;
  /** A file was sent for this document… */
  hasFile: boolean;
  /** …and is still on the server. A record can outlive its file. */
  fileAvailable: boolean;
  isImage: boolean;
}

export interface Verification {
  state: VerificationState | string;
  canDeliver: boolean;
  missing: DocumentType[];
  rejection: { reason: string | null; at: string | null } | null;
  suspendedUntil: string | null;
  verifiedAt: string | null;
  agencyName: string | null;
}

export interface CourierFile {
  profile: { name: string; email: string | null; phone: string | null; avatarUrl: string | null };
  vehicle: { type: string | null; brand: string | null; plate: string | null };
  documents: KycDocument[];
  verification: Verification;
}

/** The names `courier/settings` answered before V4, for a backend that has no `document_type` yet. */
const LEGACY_TYPES: Record<string, DocumentType> = { cni: "id_card", permis: "driver_license", carte_grise: "vehicle_registration", assurance: "insurance" };

const isDocumentType = (value: string): value is DocumentType => (DOCUMENT_TYPES as readonly string[]).includes(value);

export function parseCourierFile(raw: unknown): CourierFile {
  const data = z.object({ profile: profileSchema, vehicle: vehicleSchema.catch({ type: null, brand: null, license_plate: null }), kyc: kycSchema }).parse(raw);
  return {
    profile: {
      name: [data.profile.first_name, data.profile.last_name].filter(Boolean).join(" "),
      email: data.profile.email,
      phone: data.profile.phone,
      avatarUrl: data.profile.avatar_url,
    },
    vehicle: { type: data.vehicle.type, brand: data.vehicle.brand, plate: data.vehicle.license_plate },
    documents: data.kyc.documents
      .map((document) => ({ ...document, type: document.document_type ?? LEGACY_TYPES[document.type] ?? document.type }))
      .filter((document) => isDocumentType(document.type))
      .map((document) => ({
        id: document.status === "not_uploaded" ? null : document.id,
        type: document.type as DocumentType,
        status: document.status,
        required: document.required,
        fileName: document.file_name,
        uploadedAt: document.uploaded_at,
        rejectionReason: document.rejection_reason,
        hasFile: document.has_file,
        fileAvailable: document.file_available,
        isImage: document.mime_type?.startsWith("image/") ?? false,
      })),
    verification: {
      state: data.kyc.verification.state,
      canDeliver: data.kyc.verification.can_deliver,
      missing: data.kyc.verification.missing.filter(isDocumentType),
      rejection: data.kyc.verification.rejection,
      suspendedUntil: data.kyc.verification.suspended_until,
      verifiedAt: data.kyc.verification.verified_at,
      agencyName: data.kyc.verification.agency_name,
    },
  };
}

// ── Calls ───────────────────────────────────────────────────

export async function fetchCourierFile(): Promise<CourierFile> {
  const response = await api.get<{ data: unknown }>("courier/settings");
  return parseCourierFile(response.data);
}

/**
 * Address of the file of a document, on the portal's own origin: the relay
 * adds the session, Laravel checks the document is the courier's own. No
 * link to the host of the API, no address of the storage.
 */
export const documentFileHref = (documentId: string): string => `${API_PROXY_PREFIX}courier/settings/kyc/${encodeURIComponent(documentId)}/file`;

/** What the server takes: JPG, PNG or PDF, 5 Mo at most. Checked here to answer at once; the server checks again. */
export const ACCEPTED_FILES = ".jpg,.jpeg,.png,.pdf";
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "application/pdf"];

export function fileRefusal(file: File, t: DriverT): string | null {
  const named = /\.(jpe?g|png|pdf)$/i.test(file.name);
  if (!named || (file.type !== "" && !ACCEPTED_TYPES.includes(file.type))) return t("kyc.file.wrongType");
  if (file.size > MAX_FILE_BYTES) return t("kyc.file.tooLarge");
  if (file.size === 0) return t("kyc.file.empty");
  return null;
}

export async function uploadDocument(type: DocumentType, file: File): Promise<void> {
  const body = new FormData();
  body.append("document_type", type);
  body.append("file", file);

  let response: Response;
  try {
    response = await apiFetch("courier/settings/kyc/upload", { method: "POST", body });
  } catch {
    throw new ApiError({ message: "Network error", status: 0, code: "NETWORK" });
  }
  if (response.ok) return;

  let json: { message?: string; errors?: Record<string, string[]>; error_code?: string } = {};
  try {
    json = await response.json();
  } catch {
    // Not JSON (a gateway page): the status says enough.
  }
  throw new ApiError({ message: json.message ?? `HTTP ${response.status}`, status: response.status, code: json.error_code, errors: json.errors });
}

// ── Reading the file ────────────────────────────────────────

/** "2,1 Mo", "640 Ko" — "2.1 MB", "640 KB". */
export function formatFileSize(bytes: number, locale: string, t: DriverT): string {
  if (bytes >= 1024 * 1024) return t("kyc.file.megabytes", { size: formatNumber(bytes / (1024 * 1024), { locale }, { maximumFractionDigits: 1 }) });
  return t("kyc.file.kilobytes", { size: formatNumber(Math.max(1, Math.round(bytes / 1024)), { locale }) });
}

/** What the courier is told about where their file stands, and what to do. */
export function verificationMessage(verification: Verification, t: DriverT): { tone: "success" | "warning" | "danger" | "info" | "neutral"; title: string; body: string } {
  const agency = verification.agencyName ?? t("kyc.verification.yourAgency");
  switch (verification.state) {
    case "approved":
      return { tone: "success", title: t("kyc.verification.approved.title"), body: t("kyc.verification.approved.body") };
    case "incomplete":
      return { tone: "warning", title: t("kyc.verification.incomplete.title"), body: t("kyc.verification.incomplete.body") };
    case "pending":
      return { tone: "info", title: t("kyc.verification.pending.title"), body: t("kyc.verification.pending.body", { agency }) };
    case "rejected":
      return {
        tone: "danger",
        title: t("kyc.verification.rejected.title"),
        body: verification.rejection?.reason ? t("kyc.verification.rejected.withReason", { agency, reason: verification.rejection.reason }) : t("kyc.verification.rejected.body", { agency }),
      };
    case "paused":
      return { tone: "neutral", title: t("kyc.verification.paused.title"), body: t("kyc.verification.paused.body", { agency }) };
    case "suspended":
      return { tone: "danger", title: t("kyc.verification.suspended.title"), body: t("kyc.verification.suspended.body", { agency }) };
    default:
      return { tone: "neutral", title: t("kyc.verification.unknown.title"), body: t("kyc.verification.unknown.body") };
  }
}
