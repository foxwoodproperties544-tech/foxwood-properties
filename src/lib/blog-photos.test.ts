import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { articlePhotos, changePhoto, insertPhoto, photoCode, removePhoto } from "./blog-photos";
import { renderMarkdown } from "./markdown";

const md = "One.\n\n![A gate|Front view](/a.jpg)\n\nTwo.\n\n![describe this photo](/b.jpg)";
describe("article photos", () => {
  it("lists descriptions and captions", () => expect(articlePhotos(md)).toEqual([
    { index: 0, alt: "A gate", caption: "Front view", url: "/a.jpg" }, { index: 1, alt: "", caption: "", url: "/b.jpg" }]));
  it("changes one photo only, safely", () => {
    const next = changePhoto(md, 1, "Kennedy's [new] plot | $& view", "");
    expect(next).toContain("![A gate|Front view](/a.jpg)");
    expect(articlePhotos(next)[1]).toMatchObject({ alt: "Kennedy's (new) plot   $& view", url: "/b.jpg" });
  });
  it("removes a photo", () => expect(removePhoto(md, 0)).toBe("One.\n\nTwo.\n\n![describe this photo](/b.jpg)"));
  it("inserts on its own line", () => {
    expect(insertPhoto("One line.\nNext.", 3, "P")).toBe("One line.\n\nP\n\nNext.");
    expect(insertPhoto("", 0, "P")).toBe("P");
  });
  it("shows the description correctly to readers", () => {
    const html = renderMarkdown(photoCode("Kennedy's \"new\" plot & gate", "It's ready", "/a.jpg"));
    expect(html).toContain('alt="Kennedy&#39;s &quot;new&quot; plot &amp; gate"');
    expect(html).toContain("It&#39;s ready</figcaption>");
    expect(html.startsWith("<figure")).toBe(true);
  });
});
