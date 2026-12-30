/**
 * Prix saisi dans l'unité la plus pratique. Le serveur stocke toujours le prix par unité de vente
 * (centimes par pièce, par kg ou par litre) : la saisie « au gramme » est convertie en prix au kilo.
 */
export type SaleUnit = "piece" | "kg" | "g" | "l";
export type PriceUnit = "piece" | "kg" | "g" | "l" | "ml";

/** Unités de saisie proposées selon le mode de vente. */
export function priceUnitsFor(saleUnit: SaleUnit): { value: PriceUnit; label: string }[] {
  if (saleUnit === "kg") return [{ value: "kg", label: "€ / kilogramme" }, { value: "g", label: "€ / gramme" }];
  if (saleUnit === "g") return [{ value: "g", label: "€ / gramme" }, { value: "kg", label: "€ / kilogramme" }];
  if (saleUnit === "l") return [{ value: "l", label: "€ / litre" }, { value: "ml", label: "€ / millilitre" }];
  return [{ value: "piece", label: "€ / pièce" }];
}

/** Unité de saisie par défaut d'un mode de vente. */
export const defaultPriceUnit = (saleUnit: SaleUnit): PriceUnit => saleUnit;

const isSub = (unit: PriceUnit) => unit === "g" || unit === "ml";

/**
 * Saisie en euros -> centimes par unité de vente ; `null` si invalide.
 * Jusqu'à 2 décimales au kilo / litre / pièce, 5 au gramme / millilitre (ex. 0,0199 € le gramme = 19,90 € le kilo).
 */
export function parsePrice(input: string, unit: PriceUnit): number | null {
  const text = input.replace(/[\s\u00a0\u202f]/g, "");
  const decimals = isSub(unit) ? 5 : 2;
  const match = new RegExp(`^(\\d{1,7})(?:[.,](\\d{1,${decimals}}))?$`).exec(text);
  if (!match) return null;

  const fraction = (match[2] ?? "").padEnd(decimals, "0");
  const units = Number(match[1]) * 10 ** decimals + Number(fraction);

  // Au gramme : 1/100000 d'euro par g = 1 centime par kg.
  return units;
}

/** Centimes par unité de vente -> texte de saisie dans l'unité choisie (1990 au kilo -> "0,0199" au gramme). */
export function formatPrice(cents: number, unit: PriceUnit): string {
  // Au gramme : 4 décimales, 5 seulement si nécessaire, pour ne rien arrondir.
  return isSub(unit) ? (cents / 100000).toFixed(5).replace(/0$/, "").replace(".", ",") : (cents / 100).toFixed(2).replace(".", ",");
}
