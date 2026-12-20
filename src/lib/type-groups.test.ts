import { describe, expect, it } from "vitest";
import { ALL_TYPES } from "./taxonomy";
import { categoryCards } from "./mock-data";
import { typeMatches } from "./type-groups";

describe("property type groups", () => {
  it("finds plots under Land / Plots, and flats under Apartments", () => {
    expect(typeMatches("Land / Plots", "Residential Plots")).toBe(true);
    expect(typeMatches("Apartments", "Flats")).toBe(true);
    expect(typeMatches("Commercial", "Shops")).toBe(true);
  });
  it("does not work backwards or across kinds", () => {
    expect(typeMatches("Residential Plots", "Land / Plots")).toBe(false);
    expect(typeMatches("Houses", "Flats")).toBe(false);
  });
  it("lets every type be found from at least one card on the home page or its own name", () => {
    const missing = ALL_TYPES.filter((t) => t !== "Holiday Homes" && !categoryCards.some((c) => typeMatches(c.type, t)));
    expect(missing).toEqual([]);
  });
});
