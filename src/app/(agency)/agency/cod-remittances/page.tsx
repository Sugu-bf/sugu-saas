import type { Metadata } from "next";
import { AgencyCodRemittancesScreen } from "@/features/agency/cod-remittances/screen";

export const metadata: Metadata = {
  title: "Remises COD · Espace agence",
  description: "Les espèces encaissées à la livraison que vos livreurs vous remettent : à confirmer ou à contester.",
};

export default function AgencyCodRemittancesPage() {
  return <AgencyCodRemittancesScreen />;
}
