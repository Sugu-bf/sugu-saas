/**
 * Catalogue de référence (français) : un espace de noms par domaine, un
 * fichier JSON par langue et par espace (messages/<langue>/<espace>.json).
 *
 * Ajouter un espace : créer messages/fr/<nom>.json ET messages/en/<nom>.json,
 * puis l importer ici. Le type Messages en découle : une clé absente du
 * français est une erreur de compilation.
 */
import common from "../../messages/fr/common.json";
import shell from "../../messages/fr/shell.json";
import status from "../../messages/fr/status.json";
import errors from "../../messages/fr/errors.json";
import settings from "../../messages/fr/settings.json";
import insights from "../../messages/fr/insights.json";
import marketing from "../../messages/fr/marketing.json";
import auth from "../../messages/fr/auth.json";
import vendorCatalog from "../../messages/fr/vendorCatalog.json";
import vendorTranslations from "../../messages/fr/vendorTranslations.json";
import vendorSugubox from "../../messages/fr/vendorSugubox.json";
import vendorOrders from "../../messages/fr/vendorOrders.json";
import vendor from "../../messages/fr/vendor.json";
import finance from "../../messages/fr/finance.json";
import commercial from "../../messages/fr/commercial.json";
import agency from "../../messages/fr/agency.json";
import messaging from "../../messages/fr/messaging.json";
import driver from "../../messages/fr/driver.json";
import lanaya from "../../messages/fr/lanaya.json";
import currency from "../../messages/fr/currency.json";

export const frCatalog = {
  common,
  shell,
  status,
  errors,
  settings,
  insights,
  marketing,
  auth,
  vendorCatalog,
  vendorTranslations,
  vendorSugubox,
  vendorOrders,
  vendor,
  finance,
  commercial,
  agency,
  messaging,
  driver,
  lanaya,
  currency,
};

export type Messages = typeof frCatalog;
export type Namespace = keyof Messages;

export const NAMESPACES = Object.keys(frCatalog) as Namespace[];
