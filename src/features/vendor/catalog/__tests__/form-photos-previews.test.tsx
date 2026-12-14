import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { server } from "@/tests/mocks/server";

// BUG-V13 #6 — at the "Récapitulatif" step, the pictures just added showed as
// "Image indisponible". The release of their local addresses lived in
// `PhotosField`, which unmounts as soon as the seller leaves the "Photos" step,
// while the summary still renders the very same addresses. They must hold until
// the form itself goes away — and still be released then, so nothing leaks.

vi.mock("next/navigation", () => ({
  usePathname: () => "/vendor/products/new",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: { children: ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
// The real <Image> is kept out, but the address it is handed is what matters here.
vi.mock("next/image", () => ({
  // Un vrai <img> : c'est l'adresse qu'on lui passe qui est en cause ici.
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), message: vi.fn() } }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_API_BASE_URL: "https://api.test/api/v1", NEXT_PUBLIC_MARKETPLACE_URL: "https://feredia.com" } }));
vi.mock("@/features/auth/service", () => ({ logout: vi.fn(async () => undefined) }));
vi.mock("@/features/vendor/catalog/form/rich-text-editor", () => ({
  RichTextEditor: ({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (html: string) => void }) => (
    <textarea id={id} aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
  ),
}));

const { ProductForm } = await import("../form/product-form");

const PREVIEW = "blob:preview-1";

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

let revoked: string[];

beforeEach(() => {
  vi.clearAllMocks();
  revoked = [];
  // jsdom implements none of these.
  Element.prototype.scrollIntoView = vi.fn();
  URL.createObjectURL = vi.fn(() => PREVIEW);
  URL.revokeObjectURL = vi.fn((url: string) => {
    revoked.push(url);
  });

  server.use(
    http.get("*/api/proxy/sellers/products/categories", () => HttpResponse.json({ success: true, data: [{ id: "c1", name: "Textile" }] })),
    http.get("*/api/proxy/sellers/image-processing/capabilities", () => HttpResponse.json({ success: true, data: { enabled: false } })),
  );
});

/** Names the product (a step cannot be left without it) and adds one picture. */
async function addPhoto(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole("textbox", { name: /Nom du produit/ }), "Pagne tissé");
  await user.click(screen.getByRole("button", { name: "Suivant" }));
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  expect(input).not.toBeNull();
  await user.upload(input!, new File(["x"], "pagne.jpg", { type: "image/jpeg" }));
  await waitFor(() => expect(screen.getByAltText(/Photo 1/)).toBeInTheDocument());
}

describe("Formulaire produit : aperçus locaux des photos", () => {
  it("garde l’aperçu d’une photo ajoutée jusqu’au récapitulatif", async () => {
    const user = userEvent.setup({ delay: null });
    wrap(<ProductForm />);

    await addPhoto(user);

    // Photos → Prix et stock → Récapitulatif.
    await user.click(screen.getByRole("button", { name: "Suivant" }));
    await user.click(screen.getByRole("button", { name: "Suivant" }));
    await waitFor(() => expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toContain("Étape 4 sur 4 : Récapitulatif"));

    // L'adresse de l'aperçu n'a pas été libérée sous le récapitulatif…
    expect(revoked).not.toContain(PREVIEW);
    // … et c'est bien elle que la vignette affiche.
    expect(await screen.findByAltText(/Photo 1/)).toHaveAttribute("src", PREVIEW);
  });

  it("libère l’aperçu quand le formulaire disparaît", async () => {
    const user = userEvent.setup({ delay: null });
    const { unmount } = wrap(<ProductForm />);

    await addPhoto(user);
    expect(revoked).not.toContain(PREVIEW);

    unmount();
    expect(revoked).toContain(PREVIEW);
  });
});
