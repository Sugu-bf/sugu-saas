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
  it("shows the converted amount alone when another currency is chosen (FCFA only when printed)", () => {
    const { container } = renderWith("USD", <Money francs={8_539} />);
    const equivalent = container.querySelector("[data-money-equivalent]");
    expect(equivalent).not.toBeNull();
    expect(text(equivalent!)).toContain("15,20 $");
    expect(text(equivalent!)).not.toContain("8 539");
    expect(equivalent).toHaveAttribute("title", "Montant approximatif ; le prix réel est en FCFA.");
    expect(equivalent).toHaveClass("print:hidden");
    const printed = Array.from(container.querySelectorAll("span")).find((el) => el.classList.contains("print:inline"));
    expect(printed).toHaveClass("hidden");
    expect(text(printed!)).toBe("8 539 FCFA");
  });

  it("converts centimes and follows the language of the screen", () => {
    setTestLocale("en");
    const { container } = renderWith("EUR", <Money cents={1_000_000} />);
    expect(text(container.querySelector("[data-money-equivalent]")!)).toContain("€15.24");
    expect(container.querySelector("[data-money-equivalent]")).toHaveAttribute(
      "title",
      "Approximate amount; the real price is in FCFA.",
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
