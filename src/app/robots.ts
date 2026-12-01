import type { MetadataRoute } from "next";
import { IS_STAGING, SUGU_PRO_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }],
    host: IS_STAGING ? undefined : SUGU_PRO_URL,
    sitemap: IS_STAGING ? undefined : `${SUGU_PRO_URL}/sitemap.xml`,
  };
}
