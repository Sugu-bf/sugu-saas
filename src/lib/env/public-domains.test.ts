import { afterEach, describe, expect, it, vi } from "vitest";

describe("public links in a deployed portal", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    ["https://api-zk47m.mysugu.com/api/v1", "ws.mysugu.com"],
    ["https://api.myferedia.com/api/v1", "ws-zk47m.myferedia.com"],
  ])("keeps zk47m in metadata and storefront links with %s and %s", async (api, socket) => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://pro.sugu.pro");
    vi.stubEnv("NEXT_PUBLIC_MARKETPLACE_URL", "https://sugu.pro/");
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", api);
    vi.stubEnv("NEXT_PUBLIC_REVERB_HOST", socket);
    const { PUBLIC_MARKETPLACE_URL } = await import("./public-domains");
    const { createPublicMetadata } = await import("../seo");
    const metadata = createPublicMetadata({ title: "Vendeurs", description: "", path: "/vendeurs" });
    expect(metadata.alternates?.canonical).toBe("https://pro-zk47m.feredia.com/vendeurs");
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
    expect(PUBLIC_MARKETPLACE_URL).toBe("https://zk47m.feredia.com");
  });

  it("keeps production indexable and preserves a custom storefront", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://pro.feredia.com");
    vi.stubEnv("NEXT_PUBLIC_MARKETPLACE_URL", "https://shop.example.test");
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "https://api.myferedia.com/api/v1");
    vi.stubEnv("NEXT_PUBLIC_REVERB_HOST", "ws.myferedia.com");
    const { PUBLIC_PORTAL_URL, PUBLIC_MARKETPLACE_URL, IS_STAGING } = await import("./public-domains");
    expect(PUBLIC_PORTAL_URL).toBe("https://pro.feredia.com");
    expect(PUBLIC_MARKETPLACE_URL).toBe("https://shop.example.test");
    expect(IS_STAGING).toBe(false);
  });
});
