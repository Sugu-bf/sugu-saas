import { MarketingPageShell, marketingPageMetadata } from "@/components/marketing/marketing-page-shell";

export const generateMetadata = () => marketingPageMetadata("vendeurs");
export default function VendorsMarketingPage() { return <MarketingPageShell pageKey="vendeurs" />; }
