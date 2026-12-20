import { describe, expect, it } from "vitest";
import { DIRECTORY_COMPANIES, companySlug } from "./business-directory";
import { orderCompanies, positionFromMarker, positionNote } from "./company-positions";

const s = (i: number) => companySlug(DIRECTORY_COMPANIES[i].name);

describe("paid directory positions", () => {
  it("keeps the order when nobody has paid", () => {
    expect(orderCompanies(DIRECTORY_COMPANIES, [])).toBe(DIRECTORY_COMPANIES);
  });
  it("puts 1, 2, 3 first, then paid featured, then the rest in their old order", () => {
    const out = orderCompanies(DIRECTORY_COMPANIES, [
      { slug: s(20), kind: "featured" }, { slug: s(25), kind: "top2" }, { slug: s(30), kind: "top1" }, { slug: s(30), kind: "featured" },
    ]);
    expect(out.slice(0, 4).map((c) => companySlug(c.name))).toEqual([s(30), s(25), s(20), s(0)]);
    expect(out[0].sponsoredRank).toBe(1);
    expect(out[2].sponsored).toBe(true);
    expect(out[2].sponsoredRank).toBeUndefined();
    expect(out).toHaveLength(DIRECTORY_COMPANIES.length);
    // The shared list itself is never marked.
    expect(DIRECTORY_COMPANIES.some((c) => c.sponsored)).toBe(false);
  });
  it("always says when a position was paid for", () => {
    expect(positionNote(true)).toContain("paid");
    expect(positionFromMarker("company_top1")).toBe("top1");
    expect(positionFromMarker("company_page")).toBeUndefined();
  });
});
