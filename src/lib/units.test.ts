import { describe, expect, it } from "vitest";
import { fitsPriceAndBeds, fromPrice, lowestPrice, mostBeds, readUnits, unitChoices, usesUnits } from "./units";

const units = [{ size: "studio", price: 3000 }, { size: "2br", price: 6500 }];
describe("sizes and prices", () => {
  it("reads only known sizes with a price, in order", () => {
    expect(readUnits({ units: [{ size: "2br", price: "6500" }, { size: "castle", price: 5 }, { size: "studio", price: 3000 }, { size: "1br", price: 0 }, null] })).toEqual(units);
    expect(readUnits(null)).toEqual([]); expect(readUnits({ units: "x" })).toEqual([]);
  });
  it("gives the listing its lowest price and largest size", () => {
    expect(lowestPrice(units)).toBe(3000); expect(mostBeds(units)).toBe(2); expect(fromPrice(units)).toBe("From "); expect(fromPrice([units[0]])).toBe("");
  });
  it("matches price and bedrooms on the same size", () => {
    const p = { price: 3000, bedrooms: 2, units };
    expect(fitsPriceAndBeds(p, undefined, 4000)).toBe(true);
    expect(fitsPriceAndBeds(p, undefined, 4000, 2)).toBe(false);
    expect(fitsPriceAndBeds(p, 5000, 7000, 2)).toBe(true);
    expect(fitsPriceAndBeds({ price: 100, bedrooms: 3 }, 50, 200, 3)).toBe(true);
  });
  it("is for stays only", () => {
    expect(usesUnits("Airbnbs", "For Rent")).toBe(true); expect(usesUnits("Hotels", "For Sale")).toBe(false); expect(usesUnits("Houses", "For Rent")).toBe(false);
    expect(unitChoices("Airbnbs").map((u) => u.key)).not.toContain("suite"); expect(unitChoices("Hotels").map((u) => u.key)).toContain("suite");
  });
});
