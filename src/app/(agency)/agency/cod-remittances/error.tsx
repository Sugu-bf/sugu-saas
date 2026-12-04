"use client";

import { createPageError } from "@/components/feedback/create-page-error";

export default createPageError({
  title: "Impossible de charger les remises COD",
  description: "Une erreur est survenue lors du chargement des remises de vos livreurs.",
  logPrefix: "[Agency Remises COD]",
});
