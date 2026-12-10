// Product translation endpoints of the seller (docs/CONTENT_TRANSLATIONS.md §6)
// for the stand-in API (e2e/shell/mock-api.mjs + mock-catalog.mjs): the
// product screen, the corrections, the return to the machine translation,
// the settings and the overview, built from the products of the catalogue
// fixture. Payloads follow SellerProductTranslationService. Nothing here
// reaches a real backend or a translation engine.

const AT = "2026-12-10T07:30:00.000000Z";
const LOCALES = [
  { code: "fr", name: "Français" },
  { code: "en", name: "English" },
];

/** A few words of the fixture, as a machine would put them in English. */
const WORDS = {
  "Chemise en Faso Dan Fani": "Faso Dan Fani shirt",
  "Chemise tissée, coupe droite": "Woven shirt, straight cut",
  Couleur: "Colour",
  Taille: "Height",
  Rouge: "Red",
  Bleu: "Blue",
  Vert: "Green",
  "Rouge / M": "Red / M",
  "Bleu / L": "Blue / L",
  "Vert / S": "Green / S",
  "Pagne tissé": "Woven loincloth",
  "Savon au karité": "Shea butter soap",
  "Panier tressé": "Woven basket",
  "Miel de Fada": "Fada honey",
  Bogolan: "Bogolan",
  "Beurre de karité": "Shea butter",
  "Calebasse gravée": "Engraved calabash",
};

function machine(text) {
  if (WORDS[text]) return WORDS[text];
  const numbered = text.match(/^(.*) n°(\d+)$/);
  if (numbered && WORDS[numbered[1]]) return `${WORDS[numbered[1]]} no. ${numbered[2]}`;
  return text
    .replace("Fabriqué à Ouagadougou.", "Made in Ouagadougou.")
    .replace("Lavage à la main.", "Hand wash.")
    .replace("Tissage", "Weaving")
    .replace("Coton", "Cotton")
    .replace("tissé main", "hand woven")
    .replace("à Ouagadougou", "in Ouagadougou")
    .replace("Coupe droite", "Straight cut")
    .replace("Lavage à la main", "Hand wash");
}

/** The texts of a product, as `translatableFields()` lists them (non-empty originals only). */
function sources(item) {
  const blocks = [];
  const productFields = [["name", "text", 200, item.name]];
  if (item.shortDescription) productFields.push(["short_description", "text", 500, item.shortDescription]);
  if (item.description) productFields.push(["description", "html", null, item.description.replace(/<script[\s\S]*?<\/script>/g, "")]);
  blocks.push({ type: "products", id: item.id, label: item.name, fields: productFields });

  const options = new Map();
  for (const variant of item.variants) for (const [name, value] of Object.entries(variant.options ?? {})) (options.get(name) ?? options.set(name, new Set()).get(name)).add(value);
  for (const [name, values] of options) {
    blocks.push({ type: "product_options", id: `${item.id}-option-${name}`, label: name, fields: [["name", "text", 100, name]] });
    for (const value of values) blocks.push({ type: "product_option_values", id: `${item.id}-value-${name}-${value}`, label: value, fields: [["value", "text", 100, value]] });
  }
  for (const variant of item.variants) {
    if (variant.title && variant.title !== "Default") blocks.push({ type: "product_variants", id: variant.id, label: variant.title, fields: [["title", "text", 255, variant.title]] });
  }
  return blocks;
}

/** Translation rows of a product, by `type:id:field`; seeded with one row in each state on the showcase product. */
function rowsOf(state, item) {
  state.translationRows ??= new Map();
  if (!state.translationRows.has(item.id)) {
    const rows = new Map();
    const online = item.status === "active";
    for (const block of sources(item)) {
      for (const [field, , , original] of block.fields) {
        if (!online) continue;
        rows.set(`${block.type}:${block.id}:${field}`, { value: machine(original), origin: "machine", engine: "azure", stale: false, isNew: false, draft: null });
      }
    }
    if (item.id === "product-variants") {
      const set = (key, patch) => rows.set(key, { ...rows.get(key), ...patch });
      set(`products:${item.id}:name`, { isNew: true });
      set(`products:${item.id}:short_description`, { value: "Hand-woven shirt, straight cut", origin: "human", engine: null });
      set(`product_options:${item.id}-option-Taille:name`, { draft: { value: "Size", status: "pending", rejection_reason: null, submitted_at: AT } });
      set(`product_option_values:${item.id}-value-Couleur-Vert:value`, { draft: { value: "Greenish", status: "rejected", rejection_reason: "Gardez le nom de couleur standard : Green.", submitted_at: AT } });
      set(`product_variants:variant-41-bl:title`, { value: "Blue / Large", origin: "human", engine: null, stale: true });
    }
    state.translationRows.set(item.id, rows);
  }
  return state.translationRows.get(item.id);
}

const settingsOf = (item) => ({ sourceLocale: item.sourceLocale === undefined ? "fr" : item.sourceLocale, optOut: Boolean(item.translationOptOut) });

function localeState(state, item, withItems) {
  const rows = rowsOf(state, item);
  const { optOut } = settingsOf(item);
  const counts = { fields: 0, published: 0, machine: 0, human: 0, missing: 0, stale: 0, new: 0, pending: 0, rejected: 0 };
  const items = sources(item).map((block) => ({
    type: block.type,
    id: block.id,
    label: block.type === "products" ? null : block.label,
    fields: block.fields.map(([field, format, max, original]) => {
      const row = rows.get(`${block.type}:${block.id}:${field}`);
      const shown = row && !(optOut && row.origin === "machine") ? row : null;
      const hasValue = Boolean(shown?.value);
      counts.fields++;
      if (hasValue && !shown.stale) counts.published++;
      if (hasValue && shown.origin === "machine") counts.machine++;
      if (hasValue && shown.origin === "human") counts.human++;
      if (!hasValue) counts.missing++;
      if (hasValue && shown.stale) counts.stale++;
      if (shown?.isNew) counts.new++;
      if (row?.draft?.status === "pending") counts.pending++;
      if (row?.draft?.status === "rejected") counts.rejected++;
      return {
        field,
        format,
        max,
        original,
        value: hasValue ? shown.value : null,
        origin: hasValue ? shown.origin : null,
        engine: hasValue && shown.origin === "machine" ? shown.engine : null,
        published: hasValue && !shown.stale,
        stale: hasValue && shown.stale,
        locked: hasValue && shown.origin === "human",
        new: Boolean(shown?.isNew),
        published_at: hasValue ? AT : null,
        draft: row?.draft ?? null,
      };
    }),
  }));
  const status = optOut ? "opted_out" : item.id === "product-low" ? "in_progress" : counts.published > 0 ? "translated" : "not_translated";
  const target = settingsOf(item).sourceLocale === "en" ? { locale: "fr", name: "Français" } : { locale: "en", name: "English" };
  const entry = { ...target, status, task: status === "in_progress" ? { status: "pending", completed_at: null } : counts.published > 0 ? { status: "done", completed_at: AT } : null, counts };
  return withItems ? { ...entry, items } : entry;
}

function payload(state, item) {
  const { sourceLocale, optOut } = settingsOf(item);
  return {
    product: { id: item.id, name: item.name, status: item.status },
    source_locale: sourceLocale,
    translation_opt_out: optOut,
    auto_translated: item.status === "active" && !optOut,
    available_locales: LOCALES,
    locales: [localeState(state, item, true)],
  };
}

function matches(stateName, entry) {
  const { counts, status } = entry;
  switch (stateName) {
    case "to_review":
      return counts.new > 0;
    case "pending":
      return counts.pending > 0;
    case "rejected":
      return counts.rejected > 0;
    case "stale":
      return counts.stale > 0;
    case "failed":
      return status === "failed";
    case "in_progress":
      return status === "in_progress";
    case "not_translated":
      return counts.published === 0 && status !== "opted_out";
    case "opted_out":
      return status === "opted_out";
    default:
      return true;
  }
}

/** Handles the translation routes; answers false for any other path. */
export async function translationRoutes({ state, own, url, path, method, send, res, readJson, req }) {
  const notFound = () => (send(res, 404, { success: false, message: "Produit non trouvé." }), true);
  const answer = (item, message) => (send(res, 200, { success: true, message, data: payload(state, item) }), true);

  if (method === "GET" && path === "/sellers/translations") {
    const search = (url.searchParams.get("search") ?? "").toLowerCase();
    const ids = url.searchParams.getAll("ids[]");
    const wanted = url.searchParams.get("state");
    const perPage = Math.min(50, Math.max(1, Number(url.searchParams.get("per_page") ?? 20)));
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const products = state.products
      .filter((item) => item.storeId === "store-11" && !item.unlisted)
      .filter((item) => ids.length === 0 || ids.includes(item.id))
      .filter((item) => !search || item.name.toLowerCase().includes(search) || (item.sku ?? "").toLowerCase().includes(search))
      .sort((a, b) => (a.id === "product-variants" ? -1 : b.id === "product-variants" ? 1 : b.updatedAt.localeCompare(a.updatedAt)));
    const rows = products.map((item) => ({ item, entry: localeState(state, item, false) }));
    const summary = Object.fromEntries(["to_review", "pending", "rejected", "stale", "failed", "in_progress", "not_translated", "opted_out"].map((name) => [name, rows.filter((row) => row.entry && matches(name, row.entry)).length]));
    const filtered = rows.filter((row) => !wanted || (row.entry && matches(wanted, row.entry)));
    const slice = filtered.slice((page - 1) * perPage, page * perPage);
    send(res, 200, {
      success: true,
      data: slice.map(({ item, entry }) => ({
        id: item.id,
        name: item.name,
        sku: item.sku,
        image: (item.pictures.find((candidate) => candidate.isMain) ?? item.pictures[0])?.url ?? null,
        status: item.status,
        source_locale: settingsOf(item).sourceLocale,
        translation_opt_out: settingsOf(item).optOut,
        auto_translated: item.status === "active" && !settingsOf(item).optOut,
        updated_at: item.updatedAt,
        locales: entry ? [entry] : [],
      })),
      meta: { current_page: page, per_page: perPage, total: filtered.length, last_page: Math.max(1, Math.ceil(filtered.length / perPage)) },
      summary,
      locales: LOCALES.map((locale) => locale.code),
    });
    return true;
  }

  const screen = path.match(/^\/sellers\/products\/([^/]+)\/translations$/);
  if (method === "GET" && screen) {
    const item = own(screen[1]);
    if (!item) return notFound();
    const body = JSON.stringify({ success: true, data: payload(state, item) });
    // Opening the screen marks the machine translations as seen.
    for (const row of rowsOf(state, item).values()) row.isNew = false;
    send(res, 200, JSON.parse(body));
    return true;
  }

  const propose = path.match(/^\/sellers\/products\/([^/]+)\/translations\/([a-z]{2})$/);
  if (method === "PUT" && propose) {
    const item = own(propose[1]);
    if (!item) return notFound();
    const body = await readJson(req);
    const errors = {};
    (body.fields ?? []).forEach((entry, index) => {
      if (!String(entry.value ?? "").trim()) errors[`fields.${index}.value`] = ["La traduction ne peut pas être vide."];
    });
    if (Object.keys(errors).length > 0) return send(res, 422, { message: Object.values(errors)[0][0], errors }), true;
    const rows = rowsOf(state, item);
    for (const entry of body.fields ?? []) {
      const key = `${entry.type}:${entry.id}:${entry.field}`;
      rows.set(key, { value: null, origin: null, engine: null, stale: false, isNew: false, ...rows.get(key), draft: { value: entry.value, status: "pending", rejection_reason: null, submitted_at: new Date().toISOString() } });
    }
    return answer(item, "Votre traduction a été envoyée en vérification. Elle sera visible des acheteurs une fois validée.");
  }

  const reset = path.match(/^\/sellers\/products\/([^/]+)\/translations\/([a-z]{2})\/reset$/);
  if (method === "POST" && reset) {
    const item = own(reset[1]);
    if (!item) return notFound();
    state.translationRows.delete(item.id);
    const rows = rowsOf(state, item);
    for (const row of rows.values()) Object.assign(row, { draft: null, isNew: false });
    return answer(item, "La traduction automatique va être refaite.");
  }

  const settings = path.match(/^\/sellers\/products\/([^/]+)\/translation-settings$/);
  if (method === "PATCH" && settings) {
    const item = own(settings[1]);
    if (!item) return notFound();
    const body = await readJson(req);
    if (!("source_locale" in body) && !("translation_opt_out" in body)) {
      return send(res, 422, { message: "Indiquez la langue d'origine ou le choix de traduction.", errors: { source_locale: ["Indiquez la langue d'origine ou le choix de traduction."] } }), true;
    }
    if ("source_locale" in body) item.sourceLocale = body.source_locale;
    if ("translation_opt_out" in body) item.translationOptOut = Boolean(body.translation_opt_out);
    return answer(item, "Réglages de traduction enregistrés.");
  }

  return false;
}
