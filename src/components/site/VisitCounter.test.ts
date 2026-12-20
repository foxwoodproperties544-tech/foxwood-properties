import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { sourceOf } from "./VisitCounter";

describe("where visits come from", () => {
  const own = "www.foxwoodproperties.co.ke";
  it("names the common places", () => {
    expect(sourceOf("https://www.google.co.ke/", own)).toBe("Google");
    expect(sourceOf("https://l.facebook.com/l.php?u=x", own)).toBe("Facebook");
    expect(sourceOf("https://t.co/abc", own)).toBe("X");
  });
  it("keeps only the site name of other pages", () => {
    expect(sourceOf("https://www.example.com/private/page?id=7", own)).toBe("example.com");
    expect(sourceOf("https://notgoogle.com/", own)).toBe("notgoogle.com");
  });
  it("treats no referrer and our own pages as direct", () => {
    expect(sourceOf("", own)).toBe("Direct");
    expect(sourceOf("https://www.foxwoodproperties.co.ke/blog", own)).toBe("Direct");
    expect(sourceOf("", own, "?src=whatsapp")).toBe("whatsapp");
  });
});
