import { describe, expect, it } from "vitest";
import { makeCover, movePhoto } from "./PhotoGrid";

describe("photo order", () => {
  const a = ["1", "2", "3", "4"];
  it("puts the chosen photo first and keeps the rest in order", () => {
    expect(makeCover(a, 2)).toEqual(["3", "1", "2", "4"]);
    expect(makeCover(a, 0)).toEqual(a);
  });
  it("moves a photo one place", () => {
    expect(movePhoto(a, 1, -1)).toEqual(["2", "1", "3", "4"]);
    expect(movePhoto(a, 3, 1)).toEqual(a);
  });
});
