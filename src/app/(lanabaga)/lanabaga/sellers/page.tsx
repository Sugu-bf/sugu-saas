import type { Metadata } from "next";
import { SellersContent } from "./sellers-content";

export const metadata: Metadata = {
  title: "Mes vendeurs · Espace Lanabaga",
  description: "Les boutiques que vous avez présentées à Feredia.",
};

export default function LanabagaSellersPage() {
  return <SellersContent />;
}
