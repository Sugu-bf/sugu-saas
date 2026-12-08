import { MarketingPageShell, marketingPageMetadata } from "@/components/marketing/marketing-page-shell";

export const generateMetadata = () => marketingPageMetadata("tarifs");
export default function PricingMarketingPage() { return <MarketingPageShell pageKey="tarifs" />; }
