const portal = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/+$/, "");
const api = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";
const socket = process.env.NEXT_PUBLIC_REVERB_HOST ?? "";

// Some staging builds inherit the production portal URL while their API
// and socket already point to zk47m.
export const IS_STAGING =
  ["https://pro-zk47m.sugu.pro", "https://pro-zk47m.feredia.com"].includes(portal) ||
  /^https:\/\/api-zk47m\.(?:mysugu|myferedia)\.com(?:\/|$)/.test(api) ||
  ["ws-zk47m.mysugu.com", "ws-zk47m.myferedia.com"].includes(socket);

export const PUBLIC_PORTAL_URL = IS_STAGING ? "https://pro-zk47m.feredia.com" : "https://pro.feredia.com";

const marketplace = (process.env.NEXT_PUBLIC_MARKETPLACE_URL ?? "").replace(/\/+$/, "");
const officialMarketplace = /^https:\/\/(?:www\.)?(?:sugu\.pro|feredia\.com)$/;
const stagingMarketplace = /^https:\/\/zk47m\.(?:sugu\.pro|feredia\.com)$/;

function marketplaceUrl(): string {
  if (stagingMarketplace.test(marketplace)) return "https://zk47m.feredia.com";
  if (marketplace && !officialMarketplace.test(marketplace)) return marketplace;
  return IS_STAGING ? "https://zk47m.feredia.com" : "https://feredia.com";
}

export const PUBLIC_MARKETPLACE_URL = marketplaceUrl();
