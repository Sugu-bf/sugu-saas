import { MarketingPageShell, marketingPageMetadata } from "@/components/marketing/marketing-page-shell";

export const generateMetadata = () => marketingPageMetadata("fonctionnalites");
export default function FeaturesMarketingPage() { return <MarketingPageShell pageKey="fonctionnalites" />; }
