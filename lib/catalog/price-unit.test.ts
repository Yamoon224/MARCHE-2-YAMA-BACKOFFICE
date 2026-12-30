import { describe, expect, it } from "vitest";
import { defaultPriceUnit, formatPrice, parsePrice, priceUnitsFor } from "./price-unit";

describe("price-unit", () => {
  it("garde le prix tel quel au kilo, au litre et à la pièce", () => {
    expect(parsePrice("12,50", "kg")).toBe(1250);
    expect(parsePrice("2.7", "piece")).toBe(270);
    expect(parsePrice("12,505", "kg")).toBeNull();
  });

  it("convertit un prix au gramme en prix au kilo", () => {
    expect(parsePrice("0,02", "g")).toBe(2000);
    expect(parsePrice("0,0199", "g")).toBe(1990);
    expect(parsePrice("0,000001", "g")).toBeNull();
    expect(parsePrice("0,0199", "ml")).toBe(1990);
  });

  it("refuse les saisies invalides", () => {
    expect(parsePrice("abc", "kg")).toBeNull();
    expect(parsePrice("-1", "g")).toBeNull();
  });

  it("réaffiche un prix dans l'unité choisie", () => {
    expect(formatPrice(1990, "kg")).toBe("19,90");
    expect(formatPrice(1990, "g")).toBe("0,0199");
  });

  it("propose les unités selon le mode de vente", () => {
    expect(priceUnitsFor("kg").map((u) => u.value)).toEqual(["kg", "g"]);
    expect(priceUnitsFor("piece").map((u) => u.value)).toEqual(["piece"]);
    expect(defaultPriceUnit("l")).toBe("l");
  });
});
