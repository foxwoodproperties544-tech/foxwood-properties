import { describe, expect, test } from "vitest";
import { cleanDetails, parseKenyaPin, requiredDetails, shownDetails } from "./listing-details";

describe("listing details", () => {
  test("reads pins from coordinates and Google Maps links", () => {
    const p = { lat: -1.3833, lng: 36.9667 };
    expect(parseKenyaPin("-1.3833, 36.9667")).toEqual(p);
    expect(parseKenyaPin("https://www.google.com/maps/@-1.3833,36.9667,17z")).toEqual(p);
    expect(parseKenyaPin("https://www.google.com/maps/place/X/@-1.1,36.1,17z/data=!3m1!8m2!3d-1.3833!4d36.9667")).toEqual(p);
    expect(parseKenyaPin("https://maps.google.com/?q=-1.3833,36.9667")).toEqual(p);
    expect(parseKenyaPin("51.5, -0.12")).toBeNull();
    expect(parseKenyaPin("https://maps.app.goo.gl/abc")).toBeNull();
  });
  test("land for sale needs the essentials; rentals never ask for a title deed", () => {
    expect(requiredDetails("For Sale", "Residential Plots")).toContain("title_deed");
    expect(requiredDetails("For Sale", "Houses")).toEqual([]);
    expect(shownDetails({ title_deed: "x", water: "Borehole" }, "For Rent", "Houses").map((d) => d.key)).toEqual(["water"]);
    expect(shownDetails({}, "For Sale", "Land")[0]).toMatchObject({ key: "title_deed", value: "Ask the agent", known: false });
  });
  test("unknown keys and empty values are dropped", () => {
    expect(cleanDetails({ water: " ", hacked: "x", landmark: " Near the school " })).toEqual({ landmark: "Near the school" });
  });
});
