import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { server } from "@/tests/mocks/server";
import { setTestLocale } from "@/tests/intl";
import {
  TRANSLATED_PRODUCT_ID,
  createTranslationHandlers,
  type TranslationMock,
} from "@/tests/mocks/translations";

// Product translations, seller side, with Laravel played by MSW behind the
// real HTTP client and its relay (/api/proxy/*): what the seller sees of an
// answer, that only the texts changed are sent, how a refusal is shown, and
// the confirmations before anything is dropped.

// Typing into several fields takes a few seconds when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/vendor/translations",
  useRouter: () => ({
    push: nav.push,
    replace: nav.replace,
    back: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => nav.params,
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: { children: ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({ default: () => null }));
const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  message: vi.fn(),
}));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/env", () => ({
  env: {
    NEXT_PUBLIC_API_BASE_URL: "https://api.test/api/v1",
    NEXT_PUBLIC_MARKETPLACE_URL: "https://sugu.pro",
  },
}));
vi.mock("@/features/auth/service", () => ({ logout: vi.fn(async () => undefined) }));
// The rich text editor needs a layout engine jsdom does not have: a plain
// text area stands for it, with the same name and value.
vi.mock("@/features/vendor/catalog/form/rich-text-editor", () => ({
  RichTextEditor: ({
    id,
    label,
    value,
    onChange,
  }: {
    id: string;
    label: string;
    value: string;
    onChange: (html: string) => void;
  }) => (
    <textarea
      id={id}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const { ProductTranslationsScreen } = await import("../components/product-translations-screen");
const { TranslationOverviewScreen, readOverviewState } =
  await import("../components/overview-screen");
const { parseOverviewPage, parseProductTranslations } = await import("../contract");

function wrap(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

let mock: TranslationMock;

beforeEach(() => {
  vi.clearAllMocks();
  nav.params = new URLSearchParams();
  const fresh = createTranslationHandlers();
  mock = fresh.mock;
  server.use(...fresh.handlers);
});

async function openScreen() {
  const user = userEvent.setup({ delay: null });
  wrap(<ProductTranslationsScreen productId={TRANSLATED_PRODUCT_ID} />);
  await screen.findByRole("heading", { name: "Traductions de « Robe en pagne »" });
  return user;
}

const field = (name: string) => screen.getByRole("textbox", { name });

// ── Contract ────────────────────────────────────────────────

describe("contrat", () => {
  it("lit l'écran d'un produit et garde les statuts inconnus tels quels", () => {
    const data = parseProductTranslations({
      product: { id: 7, name: "Robe", status: "active" },
      source_locale: null,
      translation_opt_out: false,
      auto_translated: true,
      available_locales: [{ code: "fr", name: "Français" }],
      locales: [
        {
          locale: "en",
          name: "English",
          status: "brand_new",
          task: null,
          counts: { fields: 1 },
          items: [],
        },
      ],
    });
    expect(data.product.id).toBe("7");
    expect(data.sourceLocale).toBeNull();
    expect(data.locales[0]).toMatchObject({
      status: "brand_new",
      counts: { fields: 1, published: 0, pending: 0 },
    });
  });

  it("lit la vue d'ensemble, son résumé et sa pagination", () => {
    const page = parseOverviewPage({
      success: true,
      data: [],
      meta: { current_page: 2, per_page: 20, total: 57, last_page: 3 },
      summary: { to_review: 12, pending: 1 },
      locales: ["fr", "en"],
    });
    expect(page).toMatchObject({ page: 2, total: 57, lastPage: 3, locales: ["fr", "en"] });
    expect(page.summary).toMatchObject({ to_review: 12, pending: 1, rejected: 0, opted_out: 0 });
  });
});

// ── The product screen ──────────────────────────────────────

describe("Traductions d'un produit", () => {
  it("montre l'original à côté de la traduction, avec l'état de chaque texte", async () => {
    await openScreen();

    expect(screen.getByText("Vos corrections sont vérifiées par Sugu")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "English" })).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText("5 sur 7 textes visibles par les acheteurs", { exact: false }),
    ).toBeInTheDocument();

    const product = within(screen.getByRole("region", { name: "Fiche produit" }));
    expect(product.getByLabelText("Nom du produit, texte original")).toHaveTextContent(
      "Robe en pagne",
    );
    expect(field("Nom du produit, traduction en English")).toHaveValue("Wax print dress");
    expect(product.getAllByText("Automatique · Azure")).toHaveLength(2);
    expect(product.getByText("Nouveau")).toBeInTheDocument();
    expect(product.getByText("Traduction humaine")).toBeInTheDocument();
    expect(product.getByText("Pas encore traduit")).toBeInTheDocument();

    // A pending proposal is what the seller edits; buyers still see the published text.
    const option = within(screen.getByRole("region", { name: "Option « Taille »" }));
    expect(field("Nom de l'option, traduction en English")).toHaveValue("Size");
    expect(option.getByText("En vérification")).toBeInTheDocument();
    expect(option.getByText("Height")).toBeInTheDocument();

    const value = within(screen.getByRole("region", { name: "Valeur « M »" }));
    expect(value.getByText("Correction refusée", { selector: "p" })).toBeInTheDocument();
    expect(value.getByText("Motif : Gardez la taille standard : Medium.")).toBeInTheDocument();

    const variant = within(screen.getByRole("region", { name: "Variante « Rouge / M »" }));
    expect(variant.getByText("Original modifié depuis")).toBeInTheDocument();
  });

  it("n'envoie que les textes modifiés, puis montre la réponse du serveur", async () => {
    const user = await openScreen();
    const submit = screen.getByRole("button", { name: "Proposer la correction" });
    expect(submit).toBeDisabled();

    await user.clear(field("Nom du produit, traduction en English"));
    await user.type(field("Nom du produit, traduction en English"), "Wax dress");
    expect(screen.getByText("1 texte modifié, pas encore envoyé")).toBeInTheDocument();
    await user.click(submit);

    await waitFor(() => expect(mock.received).toHaveLength(1));
    expect(mock.received[0]).toEqual({
      method: "PUT",
      path: "translations/en",
      body: {
        fields: [
          { type: "products", id: TRANSLATED_PRODUCT_ID, field: "name", value: "Wax dress" },
        ],
      },
    });
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Correction envoyée. Elle sera visible des acheteurs une fois validée par Sugu.",
      ),
    );
    // The answer is shown: the proposal waits for review, nothing is left to send.
    const product = within(screen.getByRole("region", { name: "Fiche produit" }));
    expect(await product.findByText("En vérification")).toBeInTheDocument();
    expect(field("Nom du produit, traduction en English")).toHaveValue("Wax dress");
    expect(screen.getByRole("button", { name: "Proposer la correction" })).toBeDisabled();
  });

  it("refuse un texte vide avant d'appeler le serveur", async () => {
    const user = await openScreen();
    await user.clear(field("Description courte, traduction en English"));
    await user.click(screen.getByRole("button", { name: "Proposer la correction" }));

    expect(await screen.findByText("La traduction ne peut pas être vide.")).toBeInTheDocument();
    expect(field("Description courte, traduction en English")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(mock.received).toHaveLength(0);
  });

  it("place un refus 422 sur le champ visé (fields.N.value)", async () => {
    const user = await openScreen();
    await user.clear(field("Nom du produit, traduction en English"));
    await user.type(field("Nom du produit, traduction en English"), "Wax dress");
    await user.clear(field("Description courte, traduction en English"));
    await user.type(field("Description courte, traduction en English"), "<script>x</script>");
    await user.click(screen.getByRole("button", { name: "Proposer la correction" }));

    expect(await screen.findByText("Ce texte n'est pas accepté.")).toBeInTheDocument();
    expect(field("Description courte, traduction en English")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(field("Nom du produit, traduction en English")).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByText("Correction non envoyée")).toBeInTheDocument();
    // What the seller typed is kept for a retry.
    expect(field("Nom du produit, traduction en English")).toHaveValue("Wax dress");
    expect(mock.received[0].body).toMatchObject({
      fields: [{ field: "name" }, { field: "short_description" }],
    });
  }, 20_000);

  it("demande confirmation avant de revenir à la traduction automatique", async () => {
    const user = await openScreen();
    await user.click(screen.getByRole("button", { name: "Revenir à la traduction automatique" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText("Revenir à la traduction automatique en English ?"),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Annuler" }));
    expect(mock.received).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Revenir à la traduction automatique" }));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Revenir à l'automatique",
      }),
    );

    await waitFor(() =>
      expect(mock.received).toEqual([
        { method: "POST", path: "translations/en/reset", body: null },
      ]),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("La traduction automatique va être refaite."),
    );
    await waitFor(() => expect(screen.queryByText("Traduction humaine")).not.toBeInTheDocument());
  });

  it("demande confirmation avant de désactiver la traduction automatique", async () => {
    const user = await openScreen();
    await user.click(
      screen.getByRole("switch", { name: "Ne pas traduire automatiquement ce produit" }),
    );

    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText(
        /traductions automatiques déjà publiées de ce produit seront retirées/,
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Désactiver la traduction" }));

    await waitFor(() =>
      expect(mock.received).toEqual([
        { method: "PATCH", path: "translation-settings", body: { translation_opt_out: true } },
      ]),
    );
    expect(await screen.findByText("La traduction automatique est désactivée")).toBeInTheDocument();
    expect(
      screen.getByRole("switch", { name: "Ne pas traduire automatiquement ce produit" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("change la langue de rédaction", async () => {
    const user = await openScreen();
    await user.selectOptions(screen.getByLabelText("Langue de rédaction"), "en");
    await user.click(screen.getByRole("button", { name: "Enregistrer la langue" }));

    await waitFor(() =>
      expect(mock.received).toEqual([
        { method: "PATCH", path: "translation-settings", body: { source_locale: "en" } },
      ]),
    );
    // The original is now English: the target language is French.
    expect(await screen.findByRole("tab", { name: "Français" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "English" })).not.toBeInTheDocument();
  });

  it("dit qu'un produit d'une autre boutique est introuvable", async () => {
    wrap(<ProductTranslationsScreen productId="someone-else" />);
    expect(await screen.findByText("Produit introuvable")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retour aux traductions" })).toHaveAttribute(
      "href",
      "/vendor/translations",
    );
  });

  it("parle la langue de l'interface", async () => {
    setTestLocale("en");
    wrap(<ProductTranslationsScreen productId={TRANSLATED_PRODUCT_ID} />);
    expect(
      await screen.findByRole("heading", { name: "Translations of “Robe en pagne”" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Propose the correction" })).toBeDisabled();
  });
});

// ── Overview ────────────────────────────────────────────────

describe("Vue d'ensemble des traductions", () => {
  it("compte les produits par état et liste l'état de chaque langue", async () => {
    wrap(<TranslationOverviewScreen />);
    const table = within(await screen.findByRole("table", { name: "Traductions" }));
    expect(await table.findByRole("link", { name: "Robe en pagne" })).toHaveAttribute(
      "href",
      `/vendor/products/${TRANSLATED_PRODUCT_ID}/translations`,
    );
    expect(
      table.getByRole("link", { name: "Relire les traductions de Robe en pagne" }),
    ).toHaveAttribute("href", `/vendor/products/${TRANSLATED_PRODUCT_ID}/translations`);
    expect(screen.getAllByText("Traduction en cours").length).toBeGreaterThan(0);
    const summary = within(screen.getByRole("region", { name: "Produits par état de traduction" }));
    expect(
      await summary.findByRole("button", { name: /Nouvelles traductions/ }),
    ).toBeInTheDocument();
  });

  it("filtre par état, langue et recherche, côté serveur", async () => {
    const user = userEvent.setup({ delay: null });
    wrap(<TranslationOverviewScreen />);
    await screen.findAllByRole("link", { name: "Savon au karité" });

    await user.click(screen.getByRole("button", { name: /En cours/ }));
    await waitFor(() => expect(mock.overviewQueries.at(-1)?.get("state")).toBe("in_progress"));
    await waitFor(() =>
      expect(screen.queryAllByRole("link", { name: "Robe en pagne" })).toHaveLength(0),
    );

    const [localeFilter] = screen.getAllByLabelText("Langue");
    await user.selectOptions(localeFilter, "en");
    await waitFor(() => expect(mock.overviewQueries.at(-1)?.get("locale")).toBe("en"));
    // A change of filter goes back to the first page.
    expect(mock.overviewQueries.at(-1)?.get("page")).toBe("1");

    const [search] = screen.getAllByRole("searchbox");
    await user.type(search, "savon{Enter}");
    await waitFor(() => expect(mock.overviewQueries.at(-1)?.get("search")).toBe("savon"));
    expect(mock.overviewQueries.at(-1)?.get("state")).toBe("in_progress");
  });

  it("lit ses filtres dans l'adresse, et ignore ce qu'il ne connaît pas", () => {
    expect(readOverviewState(new URLSearchParams("locale=en&state=pending&q=robe&page=2"))).toEqual(
      { locale: "en", state: "pending", search: "robe", page: 2 },
    );
    expect(readOverviewState(new URLSearchParams("locale=../x&state=nope&page=-3"))).toEqual({
      locale: "",
      state: "",
      search: "",
      page: 1,
    });
  });

  it("le lien du récapitulatif quotidien ouvre la vue filtrée", async () => {
    nav.params = new URLSearchParams("state=to_review");
    wrap(<TranslationOverviewScreen />);
    await screen.findAllByRole("link", { name: "Robe en pagne" });
    expect(mock.overviewQueries[0].get("state")).toBe("to_review");
  });

  it("dit quand rien ne correspond, et propose de tout afficher", async () => {
    server.use(
      http.get("*/api/proxy/sellers/translations", () =>
        HttpResponse.json({
          success: true,
          data: [],
          meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 },
          summary: {},
          locales: ["fr", "en"],
        }),
      ),
    );
    nav.params = new URLSearchParams("q=zzz");
    wrap(<TranslationOverviewScreen />);
    expect(await screen.findByText("Aucun produit ne correspond")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Tout afficher" }).length).toBeGreaterThan(0);
  });
});
