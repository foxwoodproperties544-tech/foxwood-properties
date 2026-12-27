import { describe, expect, it } from "vitest";
import { normalizedPrice, parseSizeToSqft } from "./measure";

describe("parseSizeToSqft", () => {
  it.each([
    ["1/8 acre", 5445],
    ["50 × 100 ft (1/8 acre)", 5445],
    ["1/8 acre (50x100)", 5445],
    ["⅛ acre", 5445],
    ["Half acre", 21780],
    ["1 1/2 acres", 65340],
    ["2.5 Acres", 108900],
    ["0.125 acre", 5445],
    ["1 hectare", 107639],
    ["0.5 ha", 53820],
    ["50 x 100", 5000],
    ["50ft by 100ft", 5000],
    ["15m x 30m", 4844],
    ["1,200 sq ft", 1200],
    ["1200 sqft", 1200],
    ["500 m²", 5382],
    ["120 sq m", 1292],
    ["1200", 1200],
  ])("%s", (size, sqft) => expect(parseSizeToSqft(size)).toBe(sqft));

  it.each(["", null, "Ask agent", "3 bedrooms", "50", "1/0 acre"])("no size from %s", (size) =>
    expect(parseSizeToSqft(size)).toBeNull());
});

describe("normalizedPrice", () => {
  it("quotes land per acre", () => {
    expect(normalizedPrice(670000, "50 × 100 ft (1/8 acre)", null, "Land / Plots")?.label).toBe("KSh 5.4M/acre");
    expect(normalizedPrice(2300000, "1/8 acre", null, "Residential Plots")?.label).toBe("KSh 18M/acre");
  });
  it("quotes buildings per square foot of floor", () => {
    expect(normalizedPrice(12000000, "1,200 sqft", null, "Apartments")?.label).toBe("KSh 10.0K/sqft".replace(".0", ""));
  });
  it("shows nothing when it could mislead", () => {
    expect(normalizedPrice(14000000, "1/4 acre", null, "Houses")).toBeNull();
    for (const s of ["1/8 and 1/4 acre", "1/8 - 1/4 acre", "1/8-1/4 acre", "50x100, 100x100"])
      expect(normalizedPrice(670000, s, null, "Land / Plots")).toBeNull();
  });
});
