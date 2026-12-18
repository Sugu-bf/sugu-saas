import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { server } from "@/tests/mocks/server";
import { setTestLocale } from "@/tests/intl";

// The product form asks for the language the product is written in (what the
// automatic translation starts from) and sends it, with the refusal of the
// automatic translation, through the real HTTP client to Laravel (MSW).

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/vendor/products/new",
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: { children: ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), message: vi.fn() } }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_API_BASE_URL: "https://api.test/api/v1", NEXT_PUBLIC_MARKETPLACE_URL: "https://sugu.pro" } }));
vi.mock("@/features/auth/service", () => ({ logout: vi.fn(async () => undefined) }));
vi.mock("@/features/vendor/catalog/form/rich-text-editor", () => ({
  RichTextEditor: ({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (html: string) => void }) => (
    <textarea id={id} aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
  ),
}));

const { ProductForm } = await import("../form/product-form");
const { parseProductDetail } = await import("../contract");
const { productRow } = await import("./fixtures");

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

// These requests use Node fetch through MSW. Its multipart encoder only
// recognises its own FormData; JSDOM's would arrive as a text/plain string.
// Scope this to the draft requests: DOM forms need JSDOM's constructor.
const domFormData = globalThis.FormData;
beforeAll(async () => {
  const response = new Response("", { headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  globalThis.FormData = (await response.formData()).constructor as typeof FormData;
});
afterAll(() => {
  globalThis.FormData = domFormData;
});

let sent: FormData[];

beforeEach(() => {
  vi.clearAllMocks();
  sent = [];
  server.use(
    http.get("*/api/proxy/sellers/products/categories", () => HttpResponse.json({ success: true, data: [{ id: "c1", name: "Textile" }] })),
    http.get("*/api/proxy/sellers/image-processing/capabilities", () => HttpResponse.json({ success: true, data: { enabled: false } })),
    http.post("*/api/proxy/sellers/products", async ({ request }) => {
      sent.push(await request.formData());
      return HttpResponse.json({ success: true, data: { id: "p-new" } });
    }),
    http.post("*/api/proxy/sellers/products/:id", async ({ request }) => {
      sent.push(await request.formData());
      return HttpResponse.json({ success: true, data: { id: "p-1" } });
    }),
  );
});

describe("Formulaire produit : langue de rédaction", () => {
  it("propose la langue de l'interface pour un nouveau produit, et l'envoie", async () => {
    setTestLocale("en");
    const user = userEvent.setup({ delay: null });
    wrap(<ProductForm />);

    const language = screen.getByRole("combobox", { name: /Writing language/ });
    expect(language).toHaveValue("en");
    expect(screen.getByText(/It is used to translate the product automatically/)).toBeInTheDocument();

    await user.type(screen.getByRole("textbox", { name: /Product name/ }), "Wax dress");
    await user.click(screen.getByRole("checkbox", { name: /Do not translate this product automatically/ }));
    await user.click(screen.getAllByRole("button", { name: /Save as draft|Save draft/ })[0]);

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].get("source_locale")).toBe("en");
    expect(sent[0].get("translation_opt_out")).toBe("1");
  });

  it("garde la langue enregistrée d'un produit et envoie le choix du vendeur", async () => {
    const user = userEvent.setup({ delay: null });
    wrap(<ProductForm product={parseProductDetail(productRow({ source_locale: "fr", statusCode: "draft", status: "draft" }))} />);

    const language = screen.getByRole("combobox", { name: /Langue de rédaction/ });
    expect(language).toHaveValue("fr");
    await user.selectOptions(language, "en");
    await user.click(screen.getAllByRole("button", { name: /Enregistrer le brouillon/ })[0]);

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].get("_method")).toBe("PUT");
    expect(sent[0].get("source_locale")).toBe("en");
    expect(sent[0].get("translation_opt_out")).toBe("0");
  });
});
