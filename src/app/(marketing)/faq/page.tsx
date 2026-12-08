import { MarketingPageShell, marketingPageMetadata } from "@/components/marketing/marketing-page-shell";

export const generateMetadata = () => marketingPageMetadata("faq");
export default function FaqMarketingPage() { return <MarketingPageShell pageKey="faq" />; }
