import { describe, expect, it } from "vitest";
import { overallLight, readabilityChecks, readingMinutes, seoChecks, wordCount, youtubeId } from "./blog-seo";

const base = { title: "", keyphrase: "", slug: "", excerpt: "", content: "", cover_image: "", cover_alt: "", seo_title: "", seo_description: "" };
const seo = (v: Partial<typeof base>, label: string) => seoChecks({ ...base, ...v }).find((c) => c.label === label)?.light;
const read = (md: string, label: string) => readabilityChecks(md).find((c) => c.label === label)?.light;
const filler = (n: number) => "word ".repeat(n).trim() + ".";

describe("blog seo", () => {
  it("counts only words readers see", () => {
    expect(wordCount("## Buy land\n\n- [see plots](/properties) **now** ![x](http://a/b.png)")).toBe(5);
    expect(wordCount("")).toBe(0);
    expect(readingMinutes("word ".repeat(1000))).toBe(5);
  });
  it("needs a keyphrase", () => expect(seo({}, "Keyphrase length")).toBe("bad"));
  it("grades the title", () => {
    const k = { keyphrase: "plots in Katani" };
    expect(seo({ ...k, title: "Plots in Katani: a guide" }, "Keyphrase in title")).toBe("good");
    expect(seo({ ...k, title: "The plots in Katani guide" }, "Keyphrase in title")).toBe("good");
    expect(seo({ ...k, title: "Buying plots in Katani" }, "Keyphrase in title")).toBe("ok");
    expect(seo({ ...k, title: "Katani: plots to buy" }, "Keyphrase in title")).toBe("ok");
    expect(seo({ ...k, title: "Land in Katani" }, "Keyphrase in title")).toBe("bad");
    expect(seo({ keyphrase: "land", title: "Landlords guide" }, "Keyphrase in title")).toBe("bad");
  });
  it("grades the introduction and accepts plurals", () => {
    const k = { keyphrase: "plot in Katani" };
    expect(seo({ ...k, content: "## Hello\n\nPlots in Katani are popular." }, "Keyphrase in introduction")).toBe("good");
    expect(seo({ ...k, content: "Plots sell fast. Katani is growing." }, "Keyphrase in introduction")).toBe("ok");
    expect(seo({ ...k, content: "Hello there.\n\nPlots in Katani." }, "Keyphrase in introduction")).toBe("bad");
  });
  it("grades density", () => {
    const d = (times: number, rest: number) => seo({ keyphrase: "katani", content: `${"Katani. ".repeat(times)}${filler(rest)}` }, "Keyphrase density");
    expect(d(1, 399)).toBe("bad"); expect(d(4, 396)).toBe("good"); expect(d(20, 380)).toBe("bad"); expect(d(1, 50)).toBe("good");
  });
  it("grades headings, summary, length and width", () => {
    const k = { keyphrase: "katani" };
    expect(seo({ ...k, content: "## Katani\n\na\n\n## Roads\n\nb" }, "Keyphrase in headings")).toBe("good");
    expect(seo({ ...k, content: "## Katani\n\na\n\n## Katani roads\n\nb" }, "Keyphrase in headings")).toBe("bad");
    expect([120, 121, 156, 157].map((x) => seo({ excerpt: "x".repeat(x) }, "Summary length"))).toEqual(["ok", "good", "good", "ok"]);
    expect([249, 250, 299, 300].map((x) => seo({ content: filler(x) }, "Text length"))).toEqual(["bad", "ok", "ok", "good"]);
    expect(seo({ title: "x".repeat(90) }, "Title width")).toBe("bad");
  });
  it("tells links and photos apart", () => {
    const c = { keyphrase: "katani", content: "[Katani](/properties) [law](https://ardhi.go.ke) ![Katani plot](/a.png)" };
    expect(seo(c, "Internal links")).toBe("good"); expect(seo(c, "Outbound links")).toBe("good");
    expect(seo(c, "Competing links")).toBe("bad"); expect(seo(c, "Keyphrase in photo descriptions")).toBe("good");
    const cover = { keyphrase: "katani", title: "Katani", cover_image: "/c.jpg" };
    expect(seo(cover, "Photos")).toBe("good"); expect(seo(cover, "Keyphrase in photo descriptions")).toBe("good");
    expect(seo({ ...cover, cover_alt: "A red gate" }, "Keyphrase in photo descriptions")).toBe("ok");
    expect(seo({ content: "![x](/a.png)" }, "Internal links")).toBe("bad");
    expect(seo({ content: "![IMG_1.jpg](/a.jpg)" }, "Photo descriptions")).toBe("ok");
    expect(seo({ content: "[x](https://notfoxwoodproperties.co.ke/)" }, "Internal links")).toBe("bad");
  });
  it("grades readability", () => {
    expect(readabilityChecks("Hi")).toHaveLength(1);
    expect(read(filler(301), "Subheading distribution")).toBe("bad");
    expect(read(`${filler(280)}\n\n## Next\n\n${filler(320)}`, "Subheading distribution")).toBe("ok");
    expect(read(filler(151), "Paragraph length")).toBe("ok");
    expect(read("We buy land in Kenya today. We sell land in Kenya too. We build homes for families.", "Sentence beginnings")).toBe("bad");
    expect(read("The plot was sold by our team in Nairobi. The house was built in Karen last year.", "Passive voice")).toBe("bad");
    expect(read("Our team sold the plot in Nairobi. The road is very good and the red soil is rich.", "Passive voice")).toBe("good");
    expect(read("The price is KSh. 500 for Dr. Mutua and Engr. Kennedy in the big office today.", "Sentence beginnings")).toBe("good");
  });
  it("gives one light for a group", () => {
    expect(overallLight([{ light: "good", label: "", tip: "" }])).toBe("good");
    expect(overallLight([{ light: "bad", label: "", tip: "" }])).toBe("bad");
  });
  it("reads YouTube links", () => {
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ?t=1")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://example.com")).toBeNull();
  });
});
