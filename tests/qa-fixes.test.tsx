import { describe, expect, it } from "vitest";
import { ratingConflict } from "@/features/sentiment/protocol";
import { plural } from "@/lib/plural";

describe("rating conflicts", () => {
  it("flags a label that contradicts the star rating", () => {
    expect(ratingConflict("Positive", 1)).toBe(true);
    expect(ratingConflict("Positive", 2)).toBe(true);
    expect(ratingConflict("Negative", 4)).toBe(true);
    expect(ratingConflict("Negative", 5)).toBe(true);
  });
  it("leaves agreeing, middle and unrated reviews alone", () => {
    expect(ratingConflict("Negative", 1)).toBe(false);
    expect(ratingConflict("Positive", 3)).toBe(false);
    expect(ratingConflict("Neutral", 1)).toBe(false);
    expect(ratingConflict("Positive", null)).toBe(false);
  });
});

it("pluralizes counts", () => {
  expect(plural(1, "rated review")).toBe("1 rated review");
  expect(plural(2, "rated review")).toBe("2 rated reviews");
  expect(plural(0, "prediction disagrees", "predictions disagree")).toBe("0 predictions disagree");
});
