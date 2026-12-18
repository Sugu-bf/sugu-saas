import "@testing-library/jest-dom/vitest";
import { transferableAbortController } from "node:util";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./mocks/server";

// Vitest combines a JSDOM window with Node fetch. Undici checks the actual
// AbortSignal class; use the pair belonging to fetch, without disabling aborts.
// Node 26 also reserves the storage globals even without a storage file. Keep
// the per-window stores, never the host's persistent storage, in browser tests.
const dom = (globalThis as typeof globalThis & { jsdom?: { window: Window } }).jsdom;
if (dom) {
  const controller = transferableAbortController();
  Object.assign(globalThis, {
    AbortController: controller.constructor,
    AbortSignal: controller.signal.constructor,
  });
  for (const key of ["localStorage", "sessionStorage"] as const) {
    Object.defineProperty(globalThis, key, { configurable: true, get: () => dom.window[key] });
  }
}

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
