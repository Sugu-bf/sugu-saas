import { MarketingPageShell, marketingPageMetadata } from "@/components/marketing/marketing-page-shell";

export const generateMetadata = () => marketingPageMetadata("coursiers");
export default function CouriersMarketingPage() { return <MarketingPageShell pageKey="coursiers" />; }
