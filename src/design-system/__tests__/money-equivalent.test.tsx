import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Money } from "../money/money";
import { CurrencyProvider } from "@/i18n/currency-provider";
import { setTestLocale } from "@/tests/intl";
import { TEST_CURRENCIES } from "@/tests/currencies";

function renderWith(currency: string | null, ui: React.ReactNode) {
  return render(
    <CurrencyProvider currency={currency} currencies={TEST_CURRENCIES}>
      {ui}
    </CurrencyProvider>,
  );
}

/** The visible text, no-break spaces read as spaces. */
const text = (element: Element) => (element.textContent ?? "").replace(/ /g, " ");

describe("<Money /> — indicative equivalent in the display currency", () => {
  it("keeps FCFA first and appends a muted ≈ amount when another currency is chosen", () => {
    renderWith("USD", <Money francs={8_539} />);
    const amount = screen.getByText(
      (_, element) => element?.tagName === "SPAN" && text(element).startsWith("8 539 FCFA"),
    );
    const equivalent = amount.querySelector("[data-money-equivalent]");
    expect(equivalent).not.toBeNull();
    expect(text(equivalent!)).toContain("≈ 15,20 $");
    expect(equivalent).toHaveAttribute("title", "Montant indicatif, payé en FCFA");
    expect(equivalent).toHaveClass("text-foreground-muted", "print:hidden");
  });

  it("converts centimes and follows the language of the screen", () => {
    setTestLocale("en");
    const { container } = renderWith("EUR", <Money cents={1_000_000} />);
    expect(text(container)).toContain("10,000 FCFA ≈ €15.24");
    expect(container.querySelector("[data-money-equivalent]")).toHaveAttribute(
      "title",
      "Indicative amount, paid in FCFA",
    );
  });

  it("shows nothing more for XOF", () => {
    const { container } = renderWith("XOF", <Money francs={50_000} />);
    expect(container.querySelector("[data-money-equivalent]")).toBeNull();
    expect(screen.getByText("50 000 FCFA")).toBeInTheDocument();
  });

  it("stays FCFA only with equivalent={false} (financial screens)", () => {
    const { container } = renderWith("USD", <Money francs={50_000} equivalent={false} />);
    expect(container.querySelector("[data-money-equivalent]")).toBeNull();
    expect(screen.getByText("50 000 FCFA")).toBeInTheDocument();
  });

  it("adds no equivalent to a missing amount", () => {
    const { container } = renderWith("USD", <Money francs={null} />);
    expect(container.querySelector("[data-money-equivalent]")).toBeNull();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("shows FCFA only without a provider", () => {
    const { container } = render(<Money francs={50_000} />);
    expect(container.querySelector("[data-money-equivalent]")).toBeNull();
  });
});
