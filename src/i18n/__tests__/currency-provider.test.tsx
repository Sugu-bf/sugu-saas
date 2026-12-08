import { act, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { CurrencyProvider, useDisplayCurrency } from "../currency-provider";
import { server } from "@/tests/mocks/server";
import { TEST_CURRENCIES } from "@/tests/currencies";

function Probe() {
  const { currency, rate, currencies, ensureCurrencies, setCurrency } = useDisplayCurrency();
  return (
    <div>
      <p data-testid="currency">{currency}</p>
      <p data-testid="rate">{rate}</p>
      <p data-testid="count">{currencies.length}</p>
      <button type="button" onClick={() => void ensureCurrencies()}>
        load
      </button>
      <button type="button" onClick={() => setCurrency("eur")}>
        eur
      </button>
    </div>
  );
}

const value = (id: string) => screen.getByTestId(id).textContent;

describe("CurrencyProvider", () => {
  it("exposes the chosen currency and its rate", () => {
    render(
      <CurrencyProvider currency="USD" currencies={TEST_CURRENCIES}>
        <Probe />
      </CurrencyProvider>,
    );
    expect(value("currency")).toBe("USD");
    expect(value("rate")).toBe("0.00178");
  });

  it("falls back to XOF for an unknown, unoffered or absent currency", () => {
    for (const cookie of ["GBP", "", null]) {
      const { unmount } = render(
        <CurrencyProvider currency={cookie} currencies={TEST_CURRENCIES}>
          <Probe />
        </CurrencyProvider>,
      );
      expect(value("currency")).toBe("XOF");
      expect(value("rate")).toBe("1");
      unmount();
    }
  });

  it("falls back to XOF while the list is not loaded", () => {
    render(
      <CurrencyProvider currency="USD">
        <Probe />
      </CurrencyProvider>,
    );
    expect(value("currency")).toBe("XOF");
  });

  it("is XOF without a provider", () => {
    render(<Probe />);
    expect(value("currency")).toBe("XOF");
    expect(value("rate")).toBe("1");
  });

  it("loads the list from /api/currencies on demand, then shows the chosen currency", async () => {
    server.use(
      http.get("*/api/currencies", () =>
        HttpResponse.json({ success: true, data: { base: "XOF", currencies: TEST_CURRENCIES } }),
      ),
    );
    render(
      <CurrencyProvider currency="EUR">
        <Probe />
      </CurrencyProvider>,
    );
    expect(value("count")).toBe("0");
    await act(async () => screen.getByText("load").click());
    await waitFor(() => expect(value("count")).toBe("4"));
    expect(value("currency")).toBe("EUR");
  });

  it("keeps XOF when /api/currencies fails", async () => {
    server.use(
      http.get("*/api/currencies", () => HttpResponse.json({ success: false }, { status: 503 })),
    );
    render(
      <CurrencyProvider currency="EUR">
        <Probe />
      </CurrencyProvider>,
    );
    await act(async () => screen.getByText("load").click());
    expect(value("count")).toBe("0");
    expect(value("currency")).toBe("XOF");
  });

  it("shows a new choice at once", async () => {
    render(
      <CurrencyProvider currency="XOF" currencies={TEST_CURRENCIES}>
        <Probe />
      </CurrencyProvider>,
    );
    await act(async () => screen.getByText("eur").click());
    expect(value("currency")).toBe("EUR");
  });
});
