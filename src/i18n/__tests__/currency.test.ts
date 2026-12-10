import { describe, expect, it } from "vitest";
import {
  convertFromXof,
  formatEquivalent,
  parseCurrencies,
  resolveCurrency,
  splitCurrencies,
} from "../currency";
import { EUR, NGN, USD, XOF } from "@/tests/currencies";

const NBSP = " ";
const nb = (text: string) => text.replace(/ /g, NBSP);

describe("convertFromXof — montant affiché = montant XOF × rate, arrondi à decimals", () => {
  it("converts with the fixed BCEAO parity", () => {
    expect(convertFromXof(655_957, EUR)).toBe(1000);
    expect(convertFromXof(10_000, EUR)).toBe(15.24);
  });

  it("rounds to the decimals of the currency, half away from zero", () => {
    expect(convertFromXof(8_539, USD)).toBe(15.2); // 15.19942
    expect(convertFromXof(1_000, { rate: 0.001005, decimals: 2 })).toBe(1.01); // 1.005, not 1.00
    expect(convertFromXof(-1_000, { rate: 0.001005, decimals: 2 })).toBe(-1.01);
    expect(convertFromXof(1_001, NGN)).toBe(2603); // 2602.6
  });

  it("never yields NaN or -0", () => {
    expect(convertFromXof(Number.NaN, USD)).toBe(0);
    expect(Object.is(convertFromXof(-1, USD), -0)).toBe(false);
  });
});

describe("formatEquivalent", () => {
  it("writes the converted amount without any prefix, in the language of the screen", () => {
    expect(formatEquivalent(8_539, USD, "fr")).toBe(nb("15,20 $"));
    expect(formatEquivalent(8_539, USD, "en")).toBe(nb("$15.20"));
    expect(formatEquivalent(10_000, EUR, "fr")).toBe(nb("15,24 €"));
  });

  it("uses only no-break spaces", () => {
    expect(formatEquivalent(1_234_567, EUR, "fr")).not.toMatch(/[  ]/);
  });

  it("is null for XOF, an unknown currency or a missing amount", () => {
    expect(formatEquivalent(10_000, XOF, "fr")).toBeNull();
    expect(formatEquivalent(10_000, null, "fr")).toBeNull();
    expect(formatEquivalent(null, USD, "fr")).toBeNull();
    expect(formatEquivalent(undefined, USD, "fr")).toBeNull();
    expect(formatEquivalent(Number.POSITIVE_INFINITY, USD, "fr")).toBeNull();
  });
});

describe("parseCurrencies — the API contract", () => {
  it("keeps valid entries in API order and drops unusable ones", () => {
    const list = parseCurrencies({
      success: true,
      data: {
        base: "XOF",
        currencies: [
          XOF,
          { ...NGN, rate: "2.6" },
          { code: "GHS", name: "Cedi", rate: 0 },
          { code: "bad!", rate: 1 },
          { code: "MAD", name: "Dirham", rate: null },
          EUR,
          EUR,
          USD,
        ],
      },
    });
    expect(list.map((entry) => entry.code)).toEqual(["XOF", "NGN", "EUR", "USD"]);
    expect(list[1].rate).toBe(2.6);
  });

  it("gives an empty list for an unreadable answer", () => {
    expect(parseCurrencies(null)).toEqual([]);
    expect(parseCurrencies({ message: "Server Error" })).toEqual([]);
  });
});

describe("resolveCurrency / splitCurrencies", () => {
  it("finds an offered currency, case-insensitively, and nothing otherwise", () => {
    expect(resolveCurrency("usd", [XOF, USD])?.code).toBe("USD");
    expect(resolveCurrency("GBP", [XOF, USD])).toBeNull();
    expect(resolveCurrency(null, [XOF, USD])).toBeNull();
  });

  it("puts African currencies first, then EUR / USD", () => {
    const { african, international } = splitCurrencies([XOF, NGN, EUR, USD]);
    expect(african.map((entry) => entry.code)).toEqual(["XOF", "NGN"]);
    expect(international.map((entry) => entry.code)).toEqual(["EUR", "USD"]);
  });
});
