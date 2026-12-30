import { describe, expect, it } from "vitest";
import { companionIdentity, companionUnits, findCompanion } from "./companion";

describe("companion", () => {
  it("propose les autres modes de vente", () => {
    expect(companionUnits("kg")).toEqual(["piece", "l"]);
    expect(companionUnits("piece")).toEqual(["kg", "g", "l"]);
  });

  it("dérive la référence et l'adresse du produit principal", () => {
    expect(companionIdentity({ sku: "AILE-POULET", slug: "ailes-de-poulet" }, "piece")).toEqual({ sku: "AILE-POULET-PIECE", slug: "ailes-de-poulet-piece" });
    expect(companionIdentity({ sku: "X".repeat(40), slug: "a" }, "kg").sku).toHaveLength(40);
  });

  it("retrouve le produit du même groupe vendu autrement", () => {
    const main = { id: 1, variant_group: "ailes", sale_unit: "kg" as const };
    const list = [main, { id: 2, variant_group: "ailes", sale_unit: "kg" as const }, { id: 3, variant_group: "ailes", sale_unit: "piece" as const }, { id: 4, variant_group: "autre", sale_unit: "piece" as const }];
    expect(findCompanion(list, main)?.id).toBe(3);
    expect(findCompanion(list, { ...main, variant_group: null })).toBeNull();
  });
});
