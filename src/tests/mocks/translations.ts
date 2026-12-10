import { http, HttpResponse, type HttpHandler } from "msw";

// ============================================================
// Laravel's product translation endpoints (docs/CONTENT_TRANSLATIONS.md §6),
// played behind the BFF relay (/api/proxy/*) the browser client calls.
// Payloads follow SellerProductTranslationService::payload / overview.
// One state per `createTranslationHandlers()` call: a test starts from a
// fresh product and sees the effect of its own writes only.
// ============================================================

const API = "*/api/proxy/sellers";

export const TRANSLATED_PRODUCT_ID = "01JPRODUCT00000000000000A1";

type Field = {
  field: string;
  format: "text" | "html";
  max: number | null;
  original: string;
  value: string | null;
  origin: "machine" | "human" | null;
  engine: string | null;
  published: boolean;
  stale: boolean;
  locked: boolean;
  new: boolean;
  published_at: string | null;
  draft: { value: string | null; status: "pending" | "rejected"; rejection_reason: string | null; submitted_at: string | null } | null;
};

type Item = { type: string; id: string; label: string | null; fields: Field[] };

const AT = "2026-12-10T08:00:00.000000Z";

function machine(field: string, original: string, value: string, extra: Partial<Field> = {}): Field {
  return {
    field,
    format: "text",
    max: 200,
    original,
    value,
    origin: "machine",
    engine: "azure",
    published: true,
    stale: false,
    locked: false,
    new: false,
    published_at: AT,
    draft: null,
    ...extra,
  };
}

/** The product of the fixture, translated into English, with one field in each state the screen shows. */
export function translatedItems(): Item[] {
  return [
    {
      type: "products",
      id: TRANSLATED_PRODUCT_ID,
      label: "Robe en pagne",
      fields: [
        machine("name", "Robe en pagne", "Wax print dress", { new: true }),
        machine("short_description", "Cousue main à Ouagadougou", "Hand sewn in Ouagadougou", { max: 500 }),
        {
          ...machine("description", "<p>Robe en <strong>pagne wax</strong>, coupe ample.</p>", "<p>Dress in <strong>wax print</strong>, loose fit.</p>"),
          format: "html",
          max: null,
          origin: "human",
          engine: null,
          locked: true,
        },
        { ...machine("meta_title", "Robe en pagne wax", ""), value: null, origin: null, engine: null, published: false, published_at: null },
      ],
    },
    {
      type: "product_options",
      id: "01JOPTION000000000000000T1",
      label: "Taille",
      fields: [
        machine("name", "Taille", "Height", {
          max: 100,
          draft: { value: "Size", status: "pending", rejection_reason: null, submitted_at: AT },
        }),
      ],
    },
    {
      type: "product_option_values",
      id: "01JVALUE0000000000000000M1",
      label: "M",
      fields: [
        machine("value", "Moyen", "Medium", {
          max: 100,
          draft: { value: "Middle", status: "rejected", rejection_reason: "Gardez la taille standard : Medium.", submitted_at: AT },
        }),
      ],
    },
    {
      type: "product_variants",
      id: "01JVARIANT00000000000000R1",
      label: "Rouge / M",
      fields: [{ ...machine("title", "Rouge / Moyen", "Red / M", { max: 255 }), origin: "human", engine: null, locked: true, published: false, stale: true }],
    },
  ];
}

interface ProductState {
  name: string;
  sourceLocale: string | null;
  optOut: boolean;
  items: Item[];
}

function countsOf(items: Item[]) {
  const fields = items.flatMap((item) => item.fields);
  return {
    fields: fields.length,
    published: fields.filter((field) => field.published).length,
    machine: fields.filter((field) => field.value !== null && field.origin === "machine").length,
    human: fields.filter((field) => field.value !== null && field.origin === "human").length,
    missing: fields.filter((field) => field.value === null).length,
    stale: fields.filter((field) => field.stale).length,
    new: fields.filter((field) => field.new).length,
    pending: fields.filter((field) => field.draft?.status === "pending").length,
    rejected: fields.filter((field) => field.draft?.status === "rejected").length,
  };
}

function localeEntry(state: ProductState, withItems: boolean) {
  const counts = countsOf(state.items);
  // Target language: every proposed language but the original.
  const target = state.sourceLocale === "en" ? { locale: "fr", name: "Français" } : { locale: "en", name: "English" };
  const entry = {
    ...target,
    status: state.optOut ? "opted_out" : counts.published > 0 ? "translated" : "not_translated",
    task: { status: "done", completed_at: AT },
    counts,
  };
  return withItems ? { ...entry, items: state.items } : entry;
}

export function translationPayload(state: ProductState) {
  return {
    product: { id: TRANSLATED_PRODUCT_ID, name: state.name, status: "active" },
    source_locale: state.sourceLocale,
    translation_opt_out: state.optOut,
    auto_translated: !state.optOut,
    available_locales: [
      { code: "fr", name: "Français" },
      { code: "en", name: "English" },
    ],
    locales: [localeEntry(state, true)],
  };
}

export interface TranslationMock {
  state: ProductState;
  /** Bodies received by the writes, in order. */
  received: { method: string; path: string; body: unknown }[];
  /** Query strings of the overview reads, in order. */
  overviewQueries: URLSearchParams[];
}

export function createTranslationHandlers(): { handlers: HttpHandler[]; mock: TranslationMock } {
  const mock: TranslationMock = {
    state: { name: "Robe en pagne", sourceLocale: "fr", optOut: false, items: translatedItems() },
    received: [],
    overviewQueries: [],
  };
  const notFound = () => HttpResponse.json({ success: false, message: "Produit introuvable." }, { status: 404 });
  const answer = (message: string) => HttpResponse.json({ success: true, message, data: translationPayload(mock.state) });

  const handlers = [
    http.get(`${API}/products/:id/translations`, ({ params }) => {
      if (params.id !== TRANSLATED_PRODUCT_ID) return notFound();
      const body = { success: true, data: structuredClone(translationPayload(mock.state)) };
      // Opening the screen marks the machine translations as seen.
      for (const item of mock.state.items) for (const field of item.fields) field.new = false;
      return HttpResponse.json(body);
    }),

    http.put(`${API}/products/:id/translations/:locale`, async ({ params, request }) => {
      if (params.id !== TRANSLATED_PRODUCT_ID) return notFound();
      const body = (await request.json()) as { fields: { type: string; id: string; field: string; value: string }[] };
      mock.received.push({ method: "PUT", path: `translations/${String(params.locale)}`, body });
      const errors: Record<string, string[]> = {};
      body.fields.forEach((entry, index) => {
        if (!entry.value.trim()) errors[`fields.${index}.value`] = ["La traduction ne peut pas être vide."];
        else if (entry.value.includes("<script")) errors[`fields.${index}.value`] = ["Ce texte n'est pas accepté."];
      });
      if (Object.keys(errors).length > 0) return HttpResponse.json({ message: "Données invalides.", errors }, { status: 422 });
      for (const entry of body.fields) {
        const field = mock.state.items.find((item) => item.type === entry.type && item.id === entry.id)?.fields.find((candidate) => candidate.field === entry.field);
        if (field) field.draft = { value: entry.value, status: "pending", rejection_reason: null, submitted_at: AT };
      }
      return answer("Votre traduction a été envoyée en vérification.");
    }),

    http.post(`${API}/products/:id/translations/:locale/reset`, ({ params }) => {
      if (params.id !== TRANSLATED_PRODUCT_ID) return notFound();
      mock.received.push({ method: "POST", path: `translations/${String(params.locale)}/reset`, body: null });
      for (const item of mock.state.items) {
        for (const field of item.fields) {
          field.draft = null;
          if (field.origin === "human") Object.assign(field, { origin: "machine", engine: "azure", locked: false });
        }
      }
      return answer("La traduction automatique va être refaite.");
    }),

    http.patch(`${API}/products/:id/translation-settings`, async ({ params, request }) => {
      if (params.id !== TRANSLATED_PRODUCT_ID) return notFound();
      const body = (await request.json()) as { source_locale?: string | null; translation_opt_out?: boolean };
      mock.received.push({ method: "PATCH", path: "translation-settings", body });
      if (body.source_locale !== undefined) mock.state.sourceLocale = body.source_locale;
      if (body.translation_opt_out !== undefined) mock.state.optOut = body.translation_opt_out;
      return answer("Réglages de traduction enregistrés.");
    }),

    http.get(`${API}/translations`, ({ request }) => {
      const params = new URL(request.url).searchParams;
      mock.overviewQueries.push(params);
      const search = (params.get("search") ?? "").toLowerCase();
      const ids = params.getAll("ids[]");
      const state = params.get("state");
      const rows = [
        {
          id: TRANSLATED_PRODUCT_ID,
          name: mock.state.name,
          sku: "RP-01",
          image: null,
          status: "active",
          source_locale: mock.state.sourceLocale,
          translation_opt_out: mock.state.optOut,
          auto_translated: !mock.state.optOut,
          updated_at: AT,
          locales: [localeEntry(mock.state, false)],
        },
        {
          id: "01JPRODUCT00000000000000B2",
          name: "Savon au karité",
          sku: "SK-02",
          image: null,
          status: "active",
          source_locale: "fr",
          translation_opt_out: false,
          auto_translated: true,
          updated_at: AT,
          locales: [
            {
              locale: "en",
              name: "English",
              status: "in_progress",
              task: { status: "pending", completed_at: null },
              counts: { fields: 3, published: 0, machine: 0, human: 0, missing: 3, stale: 0, new: 0, pending: 0, rejected: 0 },
            },
          ],
        },
      ].filter((row) => (ids.length === 0 || ids.includes(row.id)) && (!search || row.name.toLowerCase().includes(search) || row.sku.toLowerCase().includes(search)) && (!state || (state === "in_progress" ? row.locales[0].status === "in_progress" : row.id === TRANSLATED_PRODUCT_ID)));
      return HttpResponse.json({
        success: true,
        data: rows,
        meta: { current_page: Number(params.get("page") ?? 1), per_page: Number(params.get("per_page") ?? 20), total: rows.length, last_page: 1 },
        summary: { to_review: 1, pending: 1, rejected: 1, stale: 1, failed: 0, in_progress: 1, not_translated: 0, opted_out: 0 },
        locales: ["fr", "en"],
      });
    }),
  ];

  return { handlers, mock };
}

/** Handlers the default MSW server starts with (dev and tests without a backend). */
export const translationHandlers = createTranslationHandlers().handlers;
