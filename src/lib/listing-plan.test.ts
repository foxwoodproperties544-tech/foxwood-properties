import { describe, expect, it } from "vitest";
import { MONTHLY_PER_LISTING, packageRange, perListingMonth } from "./listing-plan";

const pkgs = [
  { price: 500, max_listings: 2, duration_days: 10 },
  { price: 1000, max_listings: 4, duration_days: 15 },
  { price: 2500, max_listings: 6, duration_days: 20 },
  { price: 5000, max_listings: 10, duration_days: 30 },
];

describe("listing prices", () => {
  it("works out one listing for 30 days", () => {
    expect(pkgs.map(perListingMonth)).toEqual([750, 500, 625, 500]);
  });
  it("shows the monthly plan as cheaper than every package", () => {
    expect(MONTHLY_PER_LISTING).toBe(200);
    const r = packageRange(pkgs)!;
    expect(r).toEqual({ min: 500, max: 750 });
    expect(MONTHLY_PER_LISTING).toBeLessThan(r.min);
  });
  it("has no range without paid packages", () => {
    expect(packageRange([])).toBeNull();
    expect(packageRange([{ price: 0, max_listings: 1, duration_days: 5 }])).toBeNull();
  });
});
