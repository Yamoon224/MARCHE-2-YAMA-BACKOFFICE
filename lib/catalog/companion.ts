import type { SaleUnit } from "./price-unit";

/**
 * Un même article vendu de deux façons (ex. 20 €/kg ou 2,49 € la pièce) = deux produits liés par le même
 * « groupe de formats » : chacun garde son prix, son stock et ses lignes de commande ; la fiche vitrine propose le choix.
 */
export const FORMAT_LABEL: Record<SaleUnit, string> = { piece: "À la pièce", kg: "Au kilo", g: "Au gramme", l: "Au litre" };
const SUFFIX: Record<SaleUnit, string> = { piece: "piece", kg: "kg", g: "g", l: "litre" };

const isWeight = (unit: SaleUnit) => unit === "kg" || unit === "g";

/** Modes de vente que l'on peut ajouter à un produit vendu selon `main`. */
export const companionUnits = (main: SaleUnit): SaleUnit[] => (["piece", "kg", "g", "l"] as const).filter((u) => u !== main && !(isWeight(u) && isWeight(main)));

/** Référence et adresse du produit compagnon, dérivées de celles du produit principal (SKU : 40 caractères au plus). */
export function companionIdentity(main: { sku: string; slug: string }, unit: SaleUnit): { sku: string; slug: string } {
  const suffix = SUFFIX[unit];
  return { sku: `${main.sku.slice(0, 40 - suffix.length - 1)}-${suffix.toUpperCase()}`, slug: `${main.slug}-${suffix}` };
}

/** Le produit du même groupe vendu dans un autre mode que `product`, s'il existe. */
export function findCompanion<T extends { id: number; variant_group?: string | null; sale_unit: SaleUnit }>(list: T[], product: { id: number; variant_group?: string | null; sale_unit: SaleUnit }): T | null {
  if (!product.variant_group) return null;
  return list.find((p) => p.id !== product.id && p.variant_group === product.variant_group && p.sale_unit !== product.sale_unit) ?? null;
}
