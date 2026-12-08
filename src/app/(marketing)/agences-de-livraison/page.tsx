import { MarketingPageShell, marketingPageMetadata } from "@/components/marketing/marketing-page-shell";

export const generateMetadata = () => marketingPageMetadata("agences-de-livraison");
export default function AgenciesMarketingPage() { return <MarketingPageShell pageKey="agences-de-livraison" />; }
