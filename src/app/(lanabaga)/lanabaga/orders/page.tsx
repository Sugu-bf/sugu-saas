import type { Metadata } from "next";
import { OrdersContent } from "./orders-content";

export const metadata: Metadata = {
  title: "Commandes suivies · Espace Lanabaga",
  description: "Les commandes des boutiques que vous accompagnez, dont Feredia vous a confié le suivi.",
};

export default function LanabagaOrdersPage() {
  return <OrdersContent />;
}
