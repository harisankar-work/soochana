export const MODEL_ID = "Xenova/twitter-roberta-base-sentiment-latest";
export const MODEL_REVISION = "f3ec4d0925f90c3ca7ee7814f52d6ee7cf180445";
// Every row the importer accepts (it stops at 10,000 data rows). Progress is shown row by row.
export const MAX_ANALYSIS_COUNT = 10_000;
export const labels = ["Negative", "Neutral", "Positive"] as const;
export type Label = (typeof labels)[number];

// Why a model Neutral was shown as Negative. The model's own label is kept so a PM can see and overrule the change.
export type Reason =
  | { kind: "rating"; rating: number; modelLabel: Label }
  | { kind: "problem-report"; margin: number; modelLabel: Label };

export type Prediction = {
  feedbackId: string;
  label: Label;
  confidence: number;
  scores: Record<Label, number>;
  reason?: Reason;
  modelId: typeof MODEL_ID;
  modelRevision: typeof MODEL_REVISION;
};

export type WorkerRequest = { run: number; records: { id: string; text: string; rating?: number | null }[] };
export type WorkerEvent = { run: number } & (
  | { type: "download"; progress?: number }
  | { type: "initialize" | "analyse" | "done" }
  | { type: "result"; id: string; scores: unknown; problemMargin?: number }
  | { type: "row-error"; id: string }
  | { type: "error"; message: string }
);

// Extra evidence for one review. Rating comes from the CSV. problemMargin is set by the worker for model-Neutral rows.
export type Evidence = { rating?: number | null; problemMargin?: number | null };

export function parsePrediction(feedbackId: string, values: unknown, evidence: Evidence = {}): Prediction | null {
  if (!Array.isArray(values) || values.length !== labels.length) return null;
  const scores = new Map<Label, number>();
  for (const value of values) {
    const label = typeof value?.label === "string" ? labels.find((item) => item.toLowerCase() === value.label.toLowerCase()) : undefined;
    const score: unknown = value?.score;
    if (!label || scores.has(label) || typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 1) return null;
    scores.set(label, score);
  }
  const normalized = { Negative: scores.get("Negative")!, Neutral: scores.get("Neutral")!, Positive: scores.get("Positive")! };
  if (Math.abs(normalized.Negative + normalized.Neutral + normalized.Positive - 1) > 0.001) return null;
  const modelLabel = labels.reduce((best, item) => normalized[item] > normalized[best] ? item : best);
  const reason = modelLabel === "Neutral" ? neutralReason(evidence) : undefined;
  const label = reason ? "Negative" : modelLabel;
  return {
    feedbackId, label, confidence: normalized[label], scores: normalized, modelId: MODEL_ID, modelRevision: MODEL_REVISION,
    ...(reason ? { reason } : {}),
  };
}

// The sentiment model reads many factual complaints ("we were invoiced for 120 seats but have 85 users") as Neutral,
// because they contain no emotional words. Two checks can turn a model Neutral into Negative. Positive and
// Negative predictions are never changed.
//
// 1. Star rating. A rating is the customer's own verdict: 1 or 2 stars turn a model Neutral into Negative, and
//    3 to 5 stars keep the model's label.
// 2. Problem report, only for feedback without a rating (support tickets, tweets, survey answers). The review is
//    compared with general sentences that describe something going wrong and with general sentences that do not
//    (a question, a request, thanks, a problem that was fixed). If it is closer to a problem sentence by at least
//    PROBLEM_MARGIN, it is labelled Negative.
//
// The sentences are deliberately generic and were frozen before evaluation. Do not add wording from a test set:
// that is how the earlier phrase list overfit the demo. See README "Evaluation".
export const LOW_RATING = 2;
export const PROBLEM_MARGIN = 0.05;
export const PROBLEM_SENTENCES = [
  "Something is broken and does not work the way it should.",
  "It keeps failing with an error and I cannot get it to work.",
  "The result is wrong and it is causing problems for us.",
  "It stopped working after the latest update.",
  "We are still waiting and nobody has fixed the problem.",
] as const;
export const OTHER_SENTENCES = [
  "I have a question about how this works.",
  "Please add this feature, it would be a nice improvement.",
  "Thank you, everything works as expected.",
  "There was a problem, but it was fixed quickly and works fine now.",
  "It is okay. Nothing special to report.",
] as const;

const rated = (rating: number | null | undefined): rating is number => typeof rating === "number" && Number.isFinite(rating);

// A confident label can still contradict the customer's own verdict, e.g. sarcasm ("Oh brilliant, another update that breaks
// checkout") read as Positive on a 1★ review. Labels are not changed here, because the rating can be wrong too (a 5★ review
// that reports one bug). The row is flagged so a PM checks it.
export function ratingConflict(label: Label, rating: number | null | undefined) {
  if (!rated(rating)) return false;
  return (rating <= LOW_RATING && label === "Positive") || (rating >= 4 && label === "Negative");
}

// The worker runs the problem-report check only for feedback without a rating.
export function needsProblemCheck(rating: number | null | undefined) {
  return !rated(rating);
}

function neutralReason({ rating, problemMargin }: Evidence): Reason | undefined {
  if (rated(rating)) return rating <= LOW_RATING ? { kind: "rating", rating, modelLabel: "Neutral" } : undefined;
  if (typeof problemMargin === "number" && Number.isFinite(problemMargin) && problemMargin >= PROBLEM_MARGIN) {
    return { kind: "problem-report", margin: problemMargin, modelLabel: "Neutral" };
  }
  return undefined;
}

// Closest problem sentence minus closest other sentence, using unit-length MiniLM vectors.
export function problemMargin(vector: ArrayLike<number>, problems: readonly ArrayLike<number>[], others: readonly ArrayLike<number>[]) {
  const best = (set: readonly ArrayLike<number>[]) => set.reduce((top, prototype) => {
    let dot = 0;
    for (let i = 0; i < prototype.length; i++) dot += prototype[i] * vector[i];
    return Math.max(top, dot);
  }, -Infinity);
  return best(problems) - best(others);
}
