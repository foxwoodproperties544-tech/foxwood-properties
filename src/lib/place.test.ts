import { describe, expect, it } from "vitest";
import { ALL_TYPES } from "./taxonomy";
import { bedroomsInTitle, needsBedrooms, placeName } from "./place";
describe("place and bedrooms", () => {
  it("writes the same place once", () => {
    expect(placeName("kabarak", "Kabarak", "Nakuru")).toBe("Kabarak, Nakuru");
    expect(placeName("Ndege road", "Karen", "Nairobi")).toBe("Ndege road, Karen, Nairobi");
    expect(placeName(null, "", "Voi")).toBe("Voi");
  });
  it("asks homes for bedrooms", () => {
    expect(needsBedrooms("Houses", "0")).toBe(true); expect(needsBedrooms("Houses", "3")).toBe(false);
    expect(needsBedrooms("Land / Plots", "0")).toBe(false); expect(needsBedrooms("Studio Apartments", "0")).toBe(false);
    expect(ALL_TYPES).toEqual(expect.arrayContaining(["Houses", "Apartments", "Penthouses"]));
  });
  it("reads bedrooms from a title", () => {
    expect(bedroomsInTitle("3-BR BUNGALOW FOR SALE")).toBe(3); expect(bedroomsInTitle("5 bedroom house")).toBe(5);
    expect(bedroomsInTitle("1/8 Acre Plots")).toBeNull();
  });
});
