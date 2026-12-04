import { describe, expect, it } from "vitest";
import { issueTitles, keyphraseTitles, snippetTitle } from "@/features/issues/titles";

describe("issue titles", () => {
  const groups = [
    ["The refund never arrived after my return", "Still waiting on a refund for the return I sent", "Refund took three weeks after the return"],
    ["Checkout fails when I pay by card", "Card payment fails at checkout", "Checkout keeps failing on card payment"],
    ["Love the new design", "Great design, easy to read"],
  ];

  it("names each group by the words that set it apart from the other groups", () => {
    const [refund, checkout, design] = keyphraseTitles(groups);
    expect(refund).toMatch(/^Refund/);
    expect(refund).toContain("return");
    expect(checkout.toLowerCase()).toMatch(/checkout|card/);
    expect(design).toBe("Design");
    expect(keyphraseTitles(groups).every((title) => title.length <= 60)).toBe(true);
  });

  it("returns no title when nothing recurs, so the caller can fall back", () => {
    expect(keyphraseTitles([["Totally unrelated words", "Something different entirely"], ...groups])[0]).toBe("");
  });

  it("cuts a fallback snippet at a word boundary", () => {
    expect(snippetTitle("Short one")).toBe("Short one");
    const long = snippetTitle("The delivery estimate has shifted every morning and I still don't have my parcel");
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith("…")).toBe(true);
    expect(long).not.toMatch(/\s…$/);
  });
});

describe("readable issue titles", () => {
  const groups = [
    ["The refund never arrived after my return", "Still waiting on a refund for the return I sent", "Refund took three weeks after the return"],
    ["Checkout fails when I pay by card", "Card payment fails at checkout, every time", "Checkout keeps failing on card payment"],
    ["Love the new design", "Great design, easy to read"],
  ];
  const representatives = groups.map((texts) => texts[0]);

  it("takes a short clause from the group's own reviews that names its distinctive terms", () => {
    const [refund, checkout] = issueTitles(groups, representatives);
    expect(refund.toLowerCase()).toMatch(/refund/);
    expect(refund.toLowerCase()).toMatch(/return/);
    expect(refund).not.toContain(", ");
    expect(checkout).toBe("Card payment fails at checkout");
  });

  it("uses a one-term clause, and falls back to the representative review when nothing recurs", () => {
    expect(issueTitles(groups, representatives)[2]).toBe("Love the new design");
    const unrelated = [["Totally unrelated words here", "Something different entirely"], ...groups];
    expect(issueTitles(unrelated, unrelated.map((texts) => texts[0]))[0]).toBe("Totally unrelated words here");
  });
});
