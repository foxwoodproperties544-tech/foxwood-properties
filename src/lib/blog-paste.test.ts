import { describe, expect, it } from "vitest";
import { isArticlePaste, readPaste } from "./blog-paste";

const long = "Katani is a growing town near Nairobi, and many families are buying land there this year.";

describe("pasting an article as plain text", () => {
  it("finds the title, headings and paragraphs", () => {
    const r = readPaste("", `Buying plots in Katani\n\n${long}\n\nWhy choose Katani\n\n${long}\n${long}\n\nWhat does it cost?\n\n${long}`, true);
    expect(r.title).toBe("Buying plots in Katani");
    expect(r.content).toBe(`${long}\n\n## Why choose Katani\n\n${long}\n\n${long}\n\n## What does it cost?\n\n${long}`);
    expect([r.headings, r.paragraphs]).toEqual([2, 4]);
  });
  it("puts numbered sections under the heading that announces them", () => {
    const r = readPaste("", `Title here\n\n${long}\n\n2 best areas\n\n1. Kilimani\n\n${long}\n\n2. Karen\n\n${long}\n\nConclusion\n\n${long}`, true);
    expect(r.content.match(/^#+ .*/gm)).toEqual(["## 2 best areas", "### 1. Kilimani", "### 2. Karen", "## Conclusion"]);
  });
  it("keeps lists as lists", () => {
    const r = readPaste("", `You need these:\n• Title deed\n• ID card\n1) Search\n2) Pay\n${long}`, false);
    expect(r.content).toBe(`You need these:\n\n- Title deed\n- ID card\n\n1. Search\n2. Pay\n\n${long}`);
    expect(r.headings).toBe(0);
  });
  it("joins lines broken to fit a page", () => {
    expect(readPaste("", "This sentence was broken by a PDF file because the\npage was narrow.\n\nNext one is here.", false).content)
      .toBe("This sentence was broken by a PDF file because the page was narrow.\n\nNext one is here.");
  });
  it("collects the Google lines", () => {
    const r = readPaste("", `Meta Title: Plots in Katani\nMeta Description: A guide.\nFocus Keyphrase: plots in Katani\nSlug: plots-in-katani\n\nPlots in Katani guide\n\n${long}`, true);
    expect(r.extras).toEqual({ seo_title: "Plots in Katani", seo_description: "A guide.", keyphrase: "plots in Katani", slug: "plots-in-katani" });
    expect(r.title).toBe("Plots in Katani guide");
    expect(r.content).toBe(long);
  });
});

describe("pasting an article with # marks", () => {
  it("uses # as the title and keeps ## and ###", () => {
    const r = readPaste("", `# My title\n\n${long}\n\n## One\n\n**Bold** text\n\n### Two\n\n* a\n* b\n\n| A | B |\n| --- | --- |\n| 1 | 2 |`, true);
    expect(r.title).toBe("My title");
    expect(r.content).toBe(`${long}\n\n## One\n\n**Bold** text\n\n### Two\n\n- a\n- b\n\n| A | B |\n| --- | --- |\n| 1 | 2 |`);
  });
  it("moves # sections down to ##", () => {
    expect(readPaste("", `Intro text here.\n\n# One\n\nx\n\n## Two\n\ny`, true).content).toBe("Intro text here.\n\n## One\n\nx\n\n### Two\n\ny");
  });
});

it("leaves small pastes alone", () => {
  expect(isArticlePaste("<a href='x'>word</a>", "word")).toBe(false);
  expect(isArticlePaste("", "one\n\ntwo")).toBe(true);
});
