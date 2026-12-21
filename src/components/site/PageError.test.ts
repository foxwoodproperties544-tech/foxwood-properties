import { describe, expect, it } from "vitest";
import { isStaleVersionError } from "./PageError";

describe("stale version errors", () => {
  it("spots files that a newer update replaced", () => {
    expect(isStaleVersionError(new TypeError("Failed to fetch dynamically imported module: https://x/assets/a.js"))).toBe(true);
    expect(isStaleVersionError(new Error("Importing a module script failed."))).toBe(true);
  });
  it("leaves other errors alone", () => {
    expect(isStaleVersionError(new Error("Network request failed"))).toBe(false);
    expect(isStaleVersionError(undefined)).toBe(false);
  });
});
