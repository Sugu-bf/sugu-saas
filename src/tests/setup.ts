import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./mocks/server";

// Start MSW server
beforeAll(() => server.listen({ onUnhandledRequest: "warn" }));
afterEach(() => {
  server.resetHandlers();
  cleanup();
});
afterAll(() => server.close());

// ─── next-intl ───────────────────────────────────────────────
// Les composants traduits se rendent sans <NextIntlClientProvider>, avec les
// vrais catalogues (français par défaut, voir src/tests/intl.ts). Une clé
// absente fait échouer le test au lieu d'afficher « namespace.key ».
import { vi } from "vitest";
import {
  getTestLocale,
  resetTestLocale,
  testFormatter,
  testMessages,
  testTranslator,
} from "./intl";

afterEach(() => resetTestLocale());

vi.mock("next-intl", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next-intl")>();
  return {
    ...actual,
    useTranslations: (namespace?: string) => testTranslator(namespace),
    useLocale: () => getTestLocale(),
    useFormatter: () => testFormatter(),
    useMessages: () => testMessages(),
    useTimeZone: () => "Africa/Ouagadougou",
    useNow: () => new Date(),
    NextIntlClientProvider: ({ children }: { children: React.ReactNode }) => children,
  };
});

vi.mock("next-intl/server", async () => ({
  getTranslations: async (arg?: string | { namespace?: string; locale?: string }) =>
    testTranslator(
      typeof arg === "string" ? arg : arg?.namespace,
      (typeof arg === "object" && arg?.locale ? arg.locale : getTestLocale()) as never,
    ),
  getLocale: async () => getTestLocale(),
  getFormatter: async () => testFormatter(),
  getMessages: async () => testMessages(),
  getTimeZone: async () => "Africa/Ouagadougou",
  getNow: async () => new Date(),
  setRequestLocale: () => {},
  getRequestConfig: (fn: unknown) => fn,
}));
