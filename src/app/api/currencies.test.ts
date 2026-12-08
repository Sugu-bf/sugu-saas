// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { TEST_CURRENCIES } from "@/tests/currencies";

/**
 * Devise d'affichage côté BFF : la liste (GET /api/currencies), le choix
 * (PATCH /api/auth/preferences) et son retour à la connexion — le dernier
 * choix explicite gagne, comme pour la langue.
 */

const API = "https://api.example.test/api/v1";

interface Recorded {
  url: string;
  method: string;
  headers: Headers;
  body: string | null;
  init: RequestInit;
}

let calls: Recorded[] = [];
let respond: (call: Recorded) => Response | Promise<Response>;
let realFetch: typeof fetch;

const currenciesAnswer = () =>
  Response.json({
    success: true,
    data: { base: "XOF", default: "XOF", currencies: TEST_CURRENCIES },
  });

beforeEach(() => {
  process.env.API_BASE_URL = API;
  process.env.NEXT_PUBLIC_APP_URL = "https://pro.example.test";
  calls = [];
  respond = (call) =>
    call.url.endsWith("/currencies") ? currenciesAnswer() : Response.json({ success: true });
  realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const call: Recorded = {
      url: String(input),
      method: init.method ?? "GET",
      headers: new Headers(init.headers),
      body: typeof init.body === "string" ? init.body : null,
      init,
    };
    calls.push(call);
    return respond(call);
  }) as typeof fetch;
  vi.resetModules();
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

function req(path: string, init: { method?: string; body?: unknown; cookie?: string } = {}) {
  const headers = new Headers({
    "sec-fetch-site": "same-origin",
    host: "pro.example.test",
    "content-type": "application/json",
  });
  if (init.cookie) headers.set("cookie", init.cookie);
  return new NextRequest(`https://pro.example.test${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

const cookie = (res: Response, name: string) =>
  res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));

describe("GET /api/currencies", () => {
  it("relays the upstream list in the language of the screen, cached one hour", async () => {
    const { GET } = await import("./currencies/route");
    const res = await GET(req("/api/currencies", { cookie: "theme=light; NEXT_LOCALE=en" }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.currencies.map((c: { code: string }) => c.code)).toEqual([
      "XOF",
      "NGN",
      "EUR",
      "USD",
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${API}/currencies`);
    expect(calls[0].headers.get("x-locale")).toBe("en");
    expect(calls[0].init.next?.revalidate).toBe(3600);
    expect(res.headers.get("cache-control")).toContain("max-age=3600");
  });

  it("answers 503 with an empty list when the API fails, never a broken list", async () => {
    respond = () => new Response("oops", { status: 500 });
    const { GET } = await import("./currencies/route");
    const res = await GET(req("/api/currencies"));
    expect(res.status).toBe(503);
    expect((await res.json()).data.currencies).toEqual([]);
    expect(res.headers.get("cache-control")).toContain("no-store");
  });
});

describe("PATCH /api/auth/preferences — currency", () => {
  const patch = async (body: unknown, cookieHeader?: string) => {
    const { PATCH } = await import("./auth/preferences/route");
    return PATCH(req("/api/auth/preferences", { method: "PATCH", body, cookie: cookieHeader }));
  };

  it("signed out: keeps the choice on this browser, to be saved at the next sign-in", async () => {
    const res = await patch({ currency: "usd" });
    expect(res.status).toBe(200);
    expect((await res.json()).data.saved).toBe(false);
    expect(cookie(res, "sugu_currency")).toContain("sugu_currency=USD");
    expect(cookie(res, "sugu_currency_pending")).toContain("sugu_currency_pending=1");
    // The language is not marked pending by a currency choice.
    expect(cookie(res, "sugu_locale_pending")).toBeUndefined();
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
  });

  it("signed in: saves the currency on the account", async () => {
    respond = (call) =>
      call.url.endsWith("/currencies")
        ? currenciesAnswer()
        : Response.json({
            success: true,
            data: {
              locale: "fr",
              locale_chosen: true,
              currency: "EUR",
              timezone: "Africa/Ouagadougou",
            },
          });
    const res = await patch({ currency: "EUR" }, "sugu_session=TOKEN");
    const saved = calls.find((call) => call.method === "PATCH")!;

    expect(saved.url).toBe(`${API}/web-auth/preferences`);
    expect(JSON.parse(saved.body!)).toEqual({ currency: "EUR" });
    expect(saved.headers.get("authorization")).toBe("Bearer TOKEN");
    expect((await res.json()).data.saved).toBe(true);
    expect(cookie(res, "sugu_currency")).toContain("sugu_currency=EUR");
    expect(cookie(res, "sugu_currency_pending")).toMatch(/sugu_currency_pending=;|Max-Age=0/);
  });

  it("refuses a currency that is not offered", async () => {
    for (const currency of ["GBP", "dollars", 12]) {
      const res = await patch({ currency });
      expect(res.status).toBe(422);
      expect(cookie(res, "sugu_currency")).toBeUndefined();
    }
  });
});

describe("sign-in — the last explicit currency choice wins", () => {
  const backendUser = (currency: string) => ({
    id: "u1",
    name: "Awa",
    email: "awa@example.test",
    user_type: "seller",
    preferences_locale: {
      locale: "fr",
      locale_chosen: true,
      currency,
      timezone: "Africa/Ouagadougou",
    },
  });

  const signIn = async (cookieHeader: string, accountCurrency: string) => {
    const { NextResponse } = await import("next/server");
    const { applyAccountPreferencesOnLogin } = await import("@/lib/bff/locale");
    const res = NextResponse.json({});
    await applyAccountPreferencesOnLogin(
      req("/api/auth/login", { method: "POST", cookie: cookieHeader }),
      res,
      backendUser(accountCurrency),
      "TOKEN",
    );
    return res;
  };

  it("brings the account currency back to this browser", async () => {
    const res = await signIn("sugu_currency=USD", "EUR");
    expect(cookie(res, "sugu_currency")).toContain("sugu_currency=EUR");
    expect(calls).toHaveLength(0);
  });

  it("saves a currency chosen signed out on the account instead of overwriting it", async () => {
    const res = await signIn("sugu_currency=USD; sugu_currency_pending=1", "EUR");
    expect(cookie(res, "sugu_currency")).toContain("sugu_currency=USD");
    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0].body!)).toEqual({ currency: "USD" });
    expect(cookie(res, "sugu_currency_pending")).toMatch(/Max-Age=0/);
  });
});
