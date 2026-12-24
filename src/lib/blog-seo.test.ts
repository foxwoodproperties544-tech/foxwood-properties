import { describe, expect, it } from "vitest";
import { readingMinutes, seoChecks, wordCount, youtubeId } from "./blog-seo";

const base = { title: "", keyphrase: "", slug: "", excerpt: "", content: "", cover_image: "", seo_title: "", seo_description: "" };
const ok = (v: Partial<typeof base>, label: string) => seoChecks({ ...base, ...v }).find((c) => c.label.startsWith(label))?.ok;

describe("blog seo", () => {
  it("counts only words readers see", () => {
    expect(wordCount("## Buy land\n\n- [see plots](/properties) **now** ![x](http://a/b.png)")).toBe(5);
    expect(wordCount("")).toBe(0);
    expect(readingMinutes("word ".repeat(1000))).toBe(5);
  });
  it("matches whole keyphrases and uses it for a blank address", () => {
    const v = { keyphrase: "Plots in Katani", title: "Plots in Katani: a buyer's guide", content: "Plots in Katani are popular.\n\n## Why plots in Katani\n" };
    for (const l of ["Keyphrase in the title", "Keyphrase in the web", "Keyphrase near", "Keyphrase in a heading"]) expect(ok(v, l)).toBe(true);
    expect(ok({ keyphrase: "land", title: "Landlords guide" }, "Keyphrase in the title")).toBe(false);
  });
  it("skips keyphrase checks without one", () => expect(ok({}, "Keyphrase in the title")).toBeUndefined());
  it("tells links from photos and flags file names", () => {
    expect(ok({ content: "[x](/properties)" }, "Link to")).toBe(true);
    expect(ok({ content: "![x](/a.png)" }, "Link to")).toBe(false);
    expect(ok({ content: "![IMG_1.jpg](/a.jpg)" }, "Photos")).toBe(false);
  });
  it("reads YouTube links", () => {
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ?t=1")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://example.com")).toBeNull();
  });
});
