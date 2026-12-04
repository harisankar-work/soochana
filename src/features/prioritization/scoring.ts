import type { Row } from "../analytics/calculations";
import { isAssessment, needsReassessment, type Assessment, type Candidate } from "./candidates";

export const factors = ["frequency", "severity", "impact", "confidence"] as const;
export type Factor = (typeof factors)[number];
export const factorLabels: Record<Factor, string> = {
  frequency: "Frequency", severity: "Severity", impact: "Business impact", confidence: "Evidence confidence",
};
export type Weights = Record<Factor, number>;
export const defaults: Weights = { frequency: 30, severity: 30, impact: 25, confidence: 15 };
export const frequencyBenchmark = 20;

export function validWeights(weights: Weights) {
  return factors.every((factor) => Number.isFinite(weights[factor]) && weights[factor] >= 0 && weights[factor] <= 100) &&
    Math.abs(factors.reduce((sum, factor) => sum + weights[factor], 0) - 100) <= 1e-9;
}

export function score(candidate: Candidate, count: number, weights: Weights) {
  const { severity, impact, confidence } = candidate;
  if (!validWeights(weights) || !Number.isInteger(count) || count < 1 ||
    !isAssessment(severity) || !isAssessment(impact) || !isAssessment(confidence)) return null;
  const values: Weights = {
    frequency: Math.min(count / frequencyBenchmark, 1) * 100,
    severity: (severity - 1) * 25, impact: (impact - 1) * 25, confidence: (confidence - 1) * 25,
  };
  const contributions = Object.fromEntries(factors.map((factor) => [factor, values[factor] * weights[factor] / 100])) as Weights;
  const total = Math.min(100, factors.reduce((sum, factor) => sum + contributions[factor], 0));
  return { values, contributions, total };
}

export function evidenceFor(candidate: Candidate, rows: Map<string, Row>, latestDatasetDate: string | null, earliestDatasetDate: string | null) {
  const evidence = [...new Set(candidate.evidenceIds)].flatMap((id) => {
    const row = rows.get(id);
    return row ? [row] : [];
  }).sort((a, b) => a.record.originalRow - b.record.originalRow);
  const classified = evidence.filter((row) => row.sentiment);
  const negative = classified.filter((row) => row.sentiment === "Negative").length;
  const rated = evidence.flatMap((row) => row.rating === null ? [] : [row.rating]);
  const dates = evidence.flatMap((row) => row.date ? [row.date] : []).sort();
  const day = 86_400_000;
  const anchor = latestDatasetDate ? Date.parse(latestDatasetDate) : NaN;
  const datedEnough = earliestDatasetDate && Number.isFinite(anchor) && anchor - Date.parse(earliestDatasetDate) >= 55 * day;
  const recent = dates.filter((date) => anchor - Date.parse(date) < 28 * day).length;
  const previous = dates.filter((date) => {
    const age = anchor - Date.parse(date);
    return age >= 28 * day && age < 56 * day;
  }).length;
  const trend = datedEnough && recent + previous >= 4 && recent > 0 && previous > 0
    ? { recent, previous, anchor: latestDatasetDate } : null;
  return {
    evidence, missing: new Set(candidate.evidenceIds).size - evidence.length,
    classified: classified.length, negative, negativeShare: classified.length ? negative / classified.length : null,
    rated: rated.length, averageRating: rated.length ? rated.reduce((sum, rating) => sum + rating, 0) / rated.length : null,
    dated: dates.length, latest: dates.at(-1) ?? null, trend,
  };
}

export function rank(candidates: { candidate: Candidate; count: number; missing: number }[], weights: Weights) {
  return candidates.flatMap(({ candidate, count, missing }) => {
    const result = missing || needsReassessment(candidate) ? null : score(candidate, count, weights);
    return result ? [{ id: candidate.id, count, result }] : [];
  }).sort((a, b) => b.result.total - a.result.total || b.count - a.count || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export function sensitivity(current: NonNullable<ReturnType<typeof score>>, baseline: NonNullable<ReturnType<typeof score>>) {
  const changes = factors.map((factor) => ({ factor, delta: current.contributions[factor] - baseline.contributions[factor] }));
  return changes.reduce((largest, change) => Math.abs(change.delta) > Math.abs(largest.delta) ? change : largest);
}

// Suggested starting assessments from data already in the import. Severity follows negative sentiment and low ratings,
// evidence confidence follows how many reviews support the issue. Business impact, urgency and effort need knowledge
// the feedback doesn't contain, so they are never suggested. The reviewer accepts or changes every value.
export type SuggestedAssessments = { severity: Assessment | null; confidence: Assessment | null; reasons: string[] };

export function suggestAssessments(observed: Pick<ReturnType<typeof evidenceFor>, "evidence" | "negative" | "classified" | "negativeShare" | "averageRating" | "rated">): SuggestedAssessments {
  const signals = [
    ...(observed.negativeShare !== null ? [observed.negativeShare] : []),
    ...(observed.averageRating !== null ? [(5 - observed.averageRating) / 4] : []),
  ];
  const badness = signals.length ? signals.reduce((sum, value) => sum + value, 0) / signals.length : null;
  const severity = badness === null ? null : (Math.min(5, Math.max(1, 1 + Math.round(badness * 4))) as Assessment);
  const count = observed.evidence.length;
  const confidence = count ? (count >= 20 ? 5 : count >= 10 ? 4 : count >= 5 ? 3 : 2) as Assessment : null;
  const reasons = [
    severity === null ? "Severity: no sentiment or ratings to suggest from." : `Severity ${severity}: ${[
      observed.negativeShare !== null ? `${Math.round(observed.negativeShare * 100)}% negative sentiment (${observed.negative} of ${observed.classified})` : null,
      observed.averageRating !== null ? `average rating ${observed.averageRating.toFixed(1)} of 5 (${observed.rated} rated)` : null,
    ].filter(Boolean).join(", ")}.`,
    ...(confidence === null ? [] : [`Evidence confidence ${confidence}: ${count} supporting reviews (2–4 → 2, 5–9 → 3, 10–19 → 4, 20+ → 5).`]),
    "Business impact: not suggested. It depends on revenue, customers and strategy that the feedback doesn't show.",
  ];
  return { severity, confidence, reasons };
}
