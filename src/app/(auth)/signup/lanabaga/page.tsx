import type { Metadata } from "next";
import { LanabagaSignup } from "./lanabaga-signup";

export const metadata: Metadata = {
  title: "Devenir Lanabaga | Feredia",
  description: "Créez votre compte Feredia et candidatez au programme LanayaFere : Feredia examine chaque candidature avant de l'admettre.",
};

export default function LanabagaSignupPage() {
  return <LanabagaSignup />;
}
