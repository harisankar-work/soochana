import { describe, expect, it } from "vitest";
import { issueTrend, trendContext, upperTail } from "@/features/issues/trends";

const DAY = 86_400_000;
const day = (offset: number, from = "2026-11-20") => new Date(Date.parse(`${from}T00:00:00Z`) + offset * DAY).toISOString().slice(0, 10);
// `perDay` reviews a day for `days` days ending on 2026-11-20.
const daily = (days: number, perDay = 1) => Array.from({ length: days * perDay }, (_, index) => day(-Math.floor(index / perDay)));

describe("issue trends", () => {
  it("says there is no trend when the import has no dates or too short a range", () => {
    expect(trendContext([null, null])).toMatchObject({ ok: false, reason: expect.stringMatching(/no dates/) });
    expect(trendContext(daily(10))).toMatchObject({ ok: false, reason: expect.stringMatching(/only 10 days.*two full weeks/) });
    expect(issueTrend(["2026-11-20"], trendContext([]))).toMatchObject({ status: "unavailable", label: "No trend" });
  });

  it("picks weeks, 4-week periods or quarters from the date range, anchored on the newest date", () => {
    expect(trendContext(daily(14))).toMatchObject({ ok: true, unit: { days: 7 }, anchor: "2026-11-20", windows: [{ start: "2026-11-14", end: "2026-11-20", total: 7 }, { start: "2026-11-07", end: "2026-11-13", total: 7 }] });
    expect(trendContext(daily(200))).toMatchObject({ unit: { days: 28 } });
    expect(trendContext(daily(1000))).toMatchObject({ unit: { days: 91 } });
    const context = trendContext(daily(100));
    expect(context.ok && context.windows.length).toBe(8);
  });

  it("does not call a direction from fewer than five dated reviews", () => {
    const trend = issueTrend(["2026-11-20", "2026-11-19", "2026-11-18", null], trendContext(daily(60, 3)));
    expect(trend).toMatchObject({ status: "sparse", recent: { count: 3 }, previous: { count: 0 }, undated: 1 });
    expect(trend.summary).toMatch(/^Too few dated reviews/);
  });

  it("flags a clear rise and fall in share of feedback", () => {
    const context = trendContext(daily(60, 3));
    const rising = issueTrend([...daily(7).slice(0, 7), "2026-11-12"], context);
    expect(rising).toMatchObject({ status: "rising", recent: { count: 7, total: 21 }, previous: { count: 1, total: 21 } });
    expect(rising.summary).toBe("Rising. 7 reviews in the week to 2026-11-20 (33% of feedback), 1 in the week before (5%).");
    expect(issueTrend(["2026-11-20", ...Array.from({ length: 8 }, (_, i) => day(-7 - (i % 7)))], context).status).toBe("falling");
  });

  it("does not call a rise when the issue only grows with overall feedback volume", () => {
    // Overall volume triples in the latest week and the issue triples with it.
    const dates = [...Array.from({ length: 30 }, (_, i) => day(-(i % 7))), ...Array.from({ length: 10 }, (_, i) => day(-7 - (i % 7))), ...daily(30).slice(14)];
    const issue = [...Array.from({ length: 6 }, (_, i) => day(-(i % 7))), "2026-11-12", "2026-11-11"];
    expect(issueTrend(issue, trendContext(dates)).status).toBe("steady");
  });

  it("computes binomial upper tails", () => {
    expect(upperTail(5, 5, 0.5)).toBeCloseTo(1 / 32);
    expect(upperTail(0, 5, 0.5)).toBe(1);
    expect(upperTail(3, 4, 0.5)).toBeCloseTo(5 / 16);
  });
});
