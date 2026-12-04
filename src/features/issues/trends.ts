// Issue trends over time, computed in the browser from the dates already parsed on import.
//
// The latest period ends on the newest date in the analysed feedback (not today), so an old export still
// gets a trend. Its length follows the import's date range: a week for up to about four months of dates,
// four weeks for up to two years, and a quarter (91 days) beyond that.
//
// "Rising" and "Falling" compare the issue's share of all dated feedback in the latest period with the
// period before, using a one-sided binomial test at 95%. Share rather than raw count is tested, so an
// issue does not look like it is rising just because more feedback arrived overall. With fewer than
// five dated reviews across both periods the direction is not called.

const DAY = 86_400_000;
export const MIN_REVIEWS = 5;
export const SIGNIFICANCE = 0.05;
const HISTORY = 8;

export type TrendUnit = { days: number; name: string; plural: string };
const UNITS: TrendUnit[] = [
  { days: 7, name: "week", plural: "weeks" },
  { days: 28, name: "4 weeks", plural: "4-week periods" },
  { days: 91, name: "quarter", plural: "quarters" },
];

type Window = { start: string; end: string; total: number };
export type TrendContext =
  | { ok: true; unit: TrendUnit; anchor: string; windows: Window[] }
  | { ok: false; reason: string };

export type TrendStatus = "rising" | "falling" | "steady" | "sparse" | "unavailable";
export type IssueTrend = {
  status: TrendStatus;
  label: string;
  summary: string;
  unit?: TrendUnit;
  recent?: { count: number; total: number; start: string; end: string };
  previous?: { count: number; total: number; start: string; end: string };
  history?: { start: string; end: string; count: number; total: number }[];
  undated: number;
};

export const trendLabels: Record<TrendStatus, string> = {
  rising: "Rising", falling: "Falling", steady: "No clear change", sparse: "Too few dated reviews", unavailable: "No trend",
};

const time = (date: string) => Date.parse(`${date}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

// Period index counted back from the anchor: 0 is the latest period, 1 the one before, and so on.
function periodIndex(date: string, anchor: number, days: number) {
  return Math.floor((anchor - time(date)) / (days * DAY));
}

export function trendContext(dates: readonly (string | null)[]): TrendContext {
  const dated = dates.filter((date): date is string => Boolean(date)).sort();
  if (!dated.length) return { ok: false, reason: "This import has no dates, so there is no trend. Add a date column to the CSV to see trends." };
  const first = time(dated[0]);
  const anchor = time(dated.at(-1)!);
  const span = Math.round((anchor - first) / DAY) + 1;
  const unit = span <= 120 ? UNITS[0] : span <= 730 ? UNITS[1] : UNITS[2];
  // Both compared periods must lie fully inside the dated range.
  if (span < unit.days * 2) {
    return { ok: false, reason: `Dates in this import cover only ${span} ${span === 1 ? "day" : "days"}. A trend needs at least two full weeks.` };
  }
  const count = Math.min(HISTORY, Math.floor(span / unit.days));
  const windows: Window[] = Array.from({ length: count }, (_, index) => ({
    end: iso(anchor - index * unit.days * DAY), start: iso(anchor - ((index + 1) * unit.days - 1) * DAY), total: 0,
  }));
  for (const date of dated) {
    const index = periodIndex(date, anchor, unit.days);
    if (index < count) windows[index].total++;
  }
  return { ok: true, unit, anchor: iso(anchor), windows };
}

function logChoose(n: number, k: number) {
  let sum = 0;
  for (let i = 1; i <= k; i++) sum += Math.log(n - k + i) - Math.log(i);
  return sum;
}

// P(X >= k) for X ~ Binomial(n, p).
export function upperTail(k: number, n: number, p: number) {
  if (k <= 0) return 1;
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  let total = 0;
  for (let i = k; i <= n; i++) total += Math.exp(logChoose(n, i) + i * Math.log(p) + (n - i) * Math.log(1 - p));
  return Math.min(1, total);
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

const percent = (count: number, total: number) => {
  if (!total) return "0%";
  const value = (count / total) * 100;
  return value > 0 && value < 1 ? "<1%" : `${Math.round(value)}%`;
};

export function issueTrend(memberDates: readonly (string | null)[], context: TrendContext | null): IssueTrend {
  const undated = memberDates.filter((date) => !date).length;
  const unavailable = (summary: string): IssueTrend => ({ status: "unavailable", label: trendLabels.unavailable, summary, undated });
  if (!context) return unavailable("Trend not calculated.");
  if (!context.ok) return unavailable(context.reason);
  const { unit, windows } = context;
  const anchor = time(context.anchor);
  const counts = windows.map(() => 0);
  for (const date of memberDates) {
    if (!date) continue;
    const index = periodIndex(date, anchor, unit.days);
    if (index >= 0 && index < counts.length) counts[index]++;
  }
  const history = windows.map((window, index) => ({ ...window, count: counts[index] })).reverse();
  const recent = { ...windows[0], count: counts[0] };
  const previous = { ...windows[1], count: counts[1] };
  const base = { unit, recent, previous, history, undated };
  const latest = unit.days === 7 ? `the week to ${recent.end}` : unit.days === 28 ? `the 4 weeks to ${recent.end}` : `the quarter to ${recent.end}`;
  const before = unit.days === 7 ? "the week before" : unit.days === 28 ? "the 4 weeks before" : "the quarter before";
  const counted = `${recent.count} ${recent.count === 1 ? "review" : "reviews"} in ${latest} (${percent(recent.count, recent.total)} of feedback), ` +
    `${previous.count} in ${before} (${percent(previous.count, previous.total)})`;
  if (!recent.total || !previous.total) {
    return { ...base, status: "unavailable", label: trendLabels.unavailable, summary: `No feedback at all is dated in ${recent.total ? before : latest}, so there is nothing to compare.` };
  }
  const n = recent.count + previous.count;
  if (n === 0) {
    return { ...base, status: "sparse", label: trendLabels.sparse, summary: `No reviews of this issue in ${latest} or ${before}.` };
  }
  if (n < MIN_REVIEWS) {
    return { ...base, status: "sparse", label: trendLabels.sparse, summary: `Too few dated reviews to call a direction. ${capital(counted)}.` };
  }
  // Under "no change", each of the n reviews lands in the latest period in proportion to all feedback there.
  const expected = recent.total / (recent.total + previous.total);
  const rising = upperTail(recent.count, n, expected) < SIGNIFICANCE;
  const falling = upperTail(previous.count, n, 1 - expected) < SIGNIFICANCE;
  const status: TrendStatus = rising ? "rising" : falling ? "falling" : "steady";
  const lead = rising ? "Rising" : falling ? "Falling" : "No clear change";
  return { ...base, status, label: trendLabels[status], summary: `${lead}. ${capital(counted)}.` };
}
