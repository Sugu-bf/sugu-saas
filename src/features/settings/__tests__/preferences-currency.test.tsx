import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { PreferencesPanel } from "../preferences";
import { CurrencyProvider } from "@/i18n/currency-provider";
import { Money } from "@/design-system";
import { server } from "@/tests/mocks/server";
import { TEST_CURRENCIES } from "@/tests/currencies";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh, prefetch: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function renderPanel(currency: string | null = "XOF") {
  return render(
    <CurrencyProvider currency={currency} currencies={TEST_CURRENCIES}>
      <PreferencesPanel />
      <Money francs={10_000} />
    </CurrencyProvider>,
  );
}

describe("Préférences — devise d'affichage", () => {
  it("lists African currencies first, then EUR / USD in a separate group", () => {
    renderPanel();
    const select = screen.getByTestId("preferences-currency") as HTMLSelectElement;
    const groups = select.querySelectorAll("optgroup");
    expect(Array.from(groups, (group) => group.label)).toEqual(["Afrique", "International"]);
    expect(
      within(groups[0])
        .getAllByRole("option")
        .map((option) => (option as HTMLOptionElement).value),
    ).toEqual(["XOF", "NGN"]);
    expect(
      within(groups[1])
        .getAllByRole("option")
        .map((option) => (option as HTMLOptionElement).value),
    ).toEqual(["EUR", "USD"]);
    expect(select.value).toBe("XOF");
  });

  it("saves the currency on the account and shows the equivalent at once", async () => {
    let body: unknown = null;
    server.use(
      http.patch("*/api/auth/preferences", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ data: { saved: true, preferences: null } });
      }),
    );
    const { container } = renderPanel();
    expect(container.querySelector("[data-money-equivalent]")).toBeNull();

    fireEvent.change(screen.getByTestId("preferences-currency"), { target: { value: "EUR" } });

    await waitFor(() => expect(body).toEqual({ currency: "EUR" }));
    await waitFor(() =>
      expect(container.querySelector("[data-money-equivalent]")?.textContent).toContain("15,24"),
    );
    expect((screen.getByTestId("preferences-currency") as HTMLSelectElement).value).toBe("EUR");
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("goes back to the previous currency when saving fails", async () => {
    server.use(
      http.patch("*/api/auth/preferences", () =>
        HttpResponse.json({ message: "no" }, { status: 422 }),
      ),
    );
    const { container } = renderPanel("USD");
    fireEvent.change(screen.getByTestId("preferences-currency"), { target: { value: "NGN" } });
    await waitFor(() =>
      expect((screen.getByTestId("preferences-currency") as HTMLSelectElement).value).toBe("USD"),
    );
    expect(container.querySelector("[data-money-equivalent]")?.textContent).toContain("$");
  });
});
