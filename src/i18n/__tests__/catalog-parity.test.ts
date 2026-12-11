/**
 * Chaque langue déclarée dans src/i18n/locales.ts doit avoir les mêmes
 * espaces de noms, les mêmes clés et les mêmes variables ICU que le
 * français. C'est ce test qui rend sûr l'ajout d'une nouvelle langue.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, LOCALES } from "@/i18n/locales";
import { NAMESPACES } from "@/i18n/catalog";
import {
  isArgumentElement,
  isDateElement,
  isNumberElement,
  isPluralElement,
  isSelectElement,
  isTagElement,
  isTimeElement,
  parse,
  type MessageFormatElement,
} from "@formatjs/icu-messageformat-parser";

const root = path.resolve(__dirname, "../../../messages");

type Json = { [key: string]: Json } | string;

function read(locale: string, ns: string): Json {
  return JSON.parse(readFileSync(path.join(root, locale, `${ns}.json`), "utf8")) as Json;
}

function leaves(value: Json, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof value === "string") {
    out.set(prefix, value);
    return out;
  }
  for (const [key, child] of Object.entries(value)) {
    for (const [k, v] of leaves(child, prefix ? `${prefix}.${key}` : key)) out.set(k, v);
  }
  return out;
}

/**
 * Les noms de variables ICU ({name}, {count, plural, …}) et de balises
 * (<link>), lus par le vrai analyseur ICU : une branche de pluriel d'un seul
 * mot (« {Échecs} ») n'est pas une variable. Un message mal formé échoue.
 */
function icuArgs(message: string): string[] {
  const args = new Set<string>();
  const visit = (nodes: MessageFormatElement[]): void => {
    for (const node of nodes) {
      if (isTagElement(node)) {
        args.add(`<${node.value}>`);
        visit(node.children);
      } else if (isPluralElement(node) || isSelectElement(node)) {
        args.add(node.value);
        for (const option of Object.values(node.options)) visit(option.value);
      } else if (isArgumentElement(node) || isNumberElement(node) || isDateElement(node) || isTimeElement(node)) {
        args.add(node.value);
      }
    }
  };
  visit(parse(message));
  return [...args].sort();
}

describe("message catalogs", () => {
  it("lists every namespace file of the reference language", () => {
    const files = readdirSync(path.join(root, DEFAULT_LOCALE)).map((f) => f.replace(/\.json$/, ""));
    expect([...files].sort()).toEqual([...NAMESPACES].sort());
  });

  for (const locale of LOCALES.filter((l) => l !== DEFAULT_LOCALE)) {
    describe(locale, () => {
      for (const ns of NAMESPACES) {
        it(`${ns}: same keys and ICU variables as ${DEFAULT_LOCALE}`, () => {
          expect(existsSync(path.join(root, locale, `${ns}.json`))).toBe(true);
          const reference = leaves(read(DEFAULT_LOCALE, ns));
          const translated = leaves(read(locale, ns));

          expect([...translated.keys()].sort()).toEqual([...reference.keys()].sort());
          for (const [key, text] of reference) {
            expect(icuArgs(translated.get(key) ?? ""), `${ns}.${key}`).toEqual(icuArgs(text));
            expect((translated.get(key) ?? "").trim(), `${ns}.${key} vide`).not.toBe("");
          }
        });
      }
    });
  }

  it("contains no emoji (règle du projet : uniquement des icônes de la bibliothèque)", () => {
    for (const locale of LOCALES) {
      for (const ns of NAMESPACES) {
        for (const [key, text] of leaves(read(locale, ns))) {
          expect(/\p{Extended_Pictographic}/u.test(text), `${locale}/${ns}.${key}`).toBe(false);
        }
      }
    }
  });
});
