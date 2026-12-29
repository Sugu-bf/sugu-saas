import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { parseDashboardBoard } from "../contract";
import { boardPayload } from "./model.test";

// The dashboard with the server played by its hook: what it says of a quiet
// week, of a single alert and of a week that sells.

const nav = vi.hoisted(() => ({ replace: vi.fn(), params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/vendor/dashboard",
  useRouter: () => ({ push: vi.fn(), replace: nav.replace, back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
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
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_API_BASE_URL: "https://api.test/api/v1", NEXT_PUBLIC_MARKETPLACE_URL: "https://sugu.pro" } }));

const server = vi.hoisted(() => ({ board: null as unknown }));
vi.mock("../hooks", () => ({
  useDashboardBoard: () => ({ data: server.board, isPending: false, isError: false, error: null, refetch: vi.fn(), isFetching: false, isPlaceholderData: false }),
}));

const { DashboardScreen } = await import("../components/screen");

const DAYS = ["2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29"];
const week = (sold: number) => DAYS.map((date, index) => ({ date, orders: index === 0 ? sold : 0, revenue: 0 }));
const NO_TASKS = { toConfirm: 0, toPrepare: 0, oldestPendingAt: null, outOfStock: 0, lowStock: 0, unreadConversations: 0, unreadMessages: 0, ticketsAwaiting: 0, ticketId: null };
const NOTHING = {
  revenue: { value: 0, previous: 90000, change: -100 },
  orders: { value: 0, previous: 13, change: -100 },
  unitsSold: { value: 0, previous: 21, change: -100 },
  toPrepare: 0,
};

const show = (overrides: Record<string, unknown>) => {
  server.board = parseDashboardBoard(boardPayload(overrides));
  return render(<DashboardScreen />);
};
const words = () => (document.body.textContent ?? "").replace(/\s/g, " ");

beforeEach(() => {
  nav.params = new URLSearchParams();
  vi.clearAllMocks();
});

describe("a quiet week with one product out of stock", () => {
  const quiet = { kpis: NOTHING, series: week(0), topProducts: [], tasks: { ...NO_TASKS, outOfStock: 1 } };

  it("counts what waits, and names the product once", () => {
    show(quiet);
    expect(screen.getByText("Un élément nécessite votre attention.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /En rupture : Robe fleurie/ })).toHaveAttribute("href", "/vendor/products/p2");
    expect(screen.queryByRole("heading", { name: "Produits en alerte" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Produits les plus vendus" })).toBeNull();
  });

  it("compares in words, never with −100 %", () => {
    show(quiet);
    const orders = within(screen.getByRole("region", { name: "Chiffres de la période" })).getByRole("link", { name: /Commandes/ });
    expect(orders).toHaveTextContent("0Commandescontre 13 la semaine d'avant");
    expect(words()).not.toContain("−100");
  });

  it("replaces the flat chart by a sentence, and shares the store", async () => {
    const user = userEvent.setup();
    show(quiet);
    expect(screen.queryByRole("heading", { name: "Évolution des ventes" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Pas de vente ces 7 derniers jours" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Partager ma boutique" }));
    expect(await navigator.clipboard.readText()).toBe("https://sugu.pro/store/boutique-tech");
    expect(toast.success).toHaveBeenCalledWith("Lien de votre boutique copié.");
  });

  it("offers no sharing of a store the marketplace does not show", () => {
    show({ ...quiet, store: { id: "st_1", name: "Boutique Tech", slug: "boutique-tech", isPublic: false } });
    expect(screen.queryByRole("button", { name: "Partager ma boutique" })).toBeNull();
    expect(screen.getByText("Vous pourrez partager votre boutique dès sa validation.")).toBeInTheDocument();
  });
});

describe("a week that sells", () => {
  it("has one period control for the whole page", () => {
    show({});
    expect(screen.getByRole("heading", { name: "Évolution des ventes" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /jours/ })).toHaveLength(1);
  });

  it("gives the rate with what it is compared to, in the words of the period", () => {
    nav.params = new URLSearchParams("periode=30j");
    show({});
    expect(words()).toContain("+5,9 %contre 17 les 30 jours d'avant");
  });

  it("draws the orders when none is delivered yet", () => {
    show({ kpis: { ...NOTHING, orders: { value: 4, previous: 13, change: -69.2 } }, series: week(4) });
    expect(screen.getByLabelText("Mesure du graphique")).toHaveValue("orders");
  });

  it("shows the amount of each recent order, and only the actions the menu does not have", () => {
    show({});
    expect(screen.getByRole("link", { name: /FD-2026-000123/ })).toHaveTextContent(/25.000.F/);
    const actions = screen.getByRole("heading", { name: "Actions rapides" }).closest("section, div")!.parentElement!;
    expect(within(actions).getByRole("link", { name: "Ajouter un produit" })).toHaveAttribute("href", "/vendor/products/new");
    expect(within(actions).getByRole("link", { name: "Enregistrer une vente" })).toHaveAttribute("href", "/vendor/orders/new");
    expect(within(actions).queryByRole("link", { name: /Gérer mon catalogue|Voir les messages|Consulter les statistiques/ })).toBeNull();
  });
});

describe("the days under the chart", () => {
  it("stand right under their points, the ends included", () => {
    const { container } = show({ series: week(3) });
    const points = [...container.querySelectorAll<HTMLElement>("span.size-2.border-2")].map((point) => point.style.left);
    const days = [...container.querySelectorAll<HTMLElement>("span.-translate-x-1\\/2.whitespace-nowrap")].map((day) => day.style.left);
    expect(points).toHaveLength(7);
    expect(days).toEqual(points);
  });
});
