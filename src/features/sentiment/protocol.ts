export const MODEL_ID = "Xenova/twitter-roberta-base-sentiment-latest";
export const MODEL_REVISION = "f3ec4d0925f90c3ca7ee7814f52d6ee7cf180445";
// Every row the importer accepts (it stops at 10,000 data rows). Progress is shown row by row.
export const MAX_ANALYSIS_COUNT = 10_000;
export const labels = ["Negative", "Neutral", "Positive"] as const;
export type Label = (typeof labels)[number];

export type Prediction = {
  feedbackId: string;
  label: Label;
  confidence: number;
  scores: Record<Label, number>;
  // Set when a problem phrase turned the model's Neutral into Negative.
  rule?: { phrase: string; modelLabel: Label };
  modelId: typeof MODEL_ID;
  modelRevision: typeof MODEL_REVISION;
};

export type WorkerRequest = { run: number; records: { id: string; text: string }[] };
export type WorkerEvent = { run: number } & (
  | { type: "download"; progress?: number }
  | { type: "initialize" | "analyse" | "done" }
  | { type: "result"; id: string; scores: unknown }
  | { type: "row-error"; id: string }
  | { type: "error"; message: string }
);

export function parsePrediction(feedbackId: string, values: unknown, text?: string): Prediction | null {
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
  const phrase = modelLabel === "Neutral" && text ? findProblemPhrase(text) : null;
  const label = phrase ? "Negative" : modelLabel;
  return {
    feedbackId, label, confidence: normalized[label], scores: normalized, modelId: MODEL_ID, modelRevision: MODEL_REVISION,
    ...(phrase ? { rule: { phrase, modelLabel } } : {}),
  };
}

// Rule-based check for phrases that describe a product problem.
// The sentiment model reads many factual complaints ("charged my card twice") as Neutral,
// because they contain no emotional words. When the model says Neutral and one of these
// phrases appears, the review is labelled Negative and the matched phrase is kept as evidence.
// Positive predictions are never changed, so mixed reviews that end well keep their label.

const patterns: RegExp[] = [
  // Payments and refunds
  /\bcharged\b[^.!?]{0,30}\b(twice|two times|double|again)\b/,
  /\b(double|duplicate|two)\s+(card\s+)?(charges?|payments?)\b/,
  /\bpayment\s+(error|failed|fails|failure|declined)\b/,
  /\brefund\b[^.!?]{0,60}\b(hasn'?t|has not|never|not yet|still|stuck|missing)\b/,
  /\b(money|refund|balance)\b[^.!?]{0,40}\b(hasn'?t|has not|never|didn'?t|did not)\s+(reached|arrived|come|appeared|shown?)\b/,
  /\b(still|statement)\b[^.!?]{0,30}\b(doesn'?t|does not)\s+show\b/,
  /\b(stayed|still|remains?)\s+empty\b/,
  // Delivery
  // "never received so many compliments" is praise, so a comparison right after "received" is skipped.
  /\b(hasn'?t|has not|haven'?t|have not|never)\s+(arrived|shipped|been delivered|received)\b(?!\s+(so|as|such|this|that|more)\b)/,
  /\b(overdue|delayed|late delivery|lost (my )?(parcel|package|order))\b/,
  /\b(days?|weeks?)\s+(after|late|past)\b[^.!?]{0,30}\b(promised|expected|due|estimate)/,
  /\bno\s+(delivery\s+)?updates?\b|\bhasn'?t been an? (delivery )?update\b|\bthere hasn'?t been\b/,
  // Errors, crashes and broken flows
  // Bare "freezing" is left out because it usually means cold weather ("my freezing office").
  /\b(crash(es|ed|ing)?|freezes|froze|freezing up|keeps? (crashing|freezing|logging)|closes whenever)\b/,
  /\b(error|timed out|time[sd]? out|blank (screen|page|checkout)|empty basket)\b/,
  // "didn't work for me" or "doesn't work with my jeans" is a matter of taste or fit, not a fault.
  /\b(doesn'?t|does not|won'?t|will not|didn'?t|did not|can'?t|cannot|couldn'?t)\s+(work|load|open|log ?in|sign ?in|accept(ed)?|connect|save)\b(?!\s+(for|on|with)\b)/,
  /\b(none of them|not) (are |were )?accepted\b|\b(has |had )?expired\b/,
  // "broken in" describes worn-in clothes or shoes.
  /\b(broken(?!\s+in\b)|stopped working|not working|isn'?t working|failed|fails)\b/,
  /\b(kept|keeps) spinning\b|\bstuck (on|at|in)\b/,
  /\breset(s)? every time\b|\bevery time I\b[^.!?]{0,40}\b(reset|lose|lost|fail)/,
  /\b(says|shows|marks?)\b[^.!?]{0,40}\b(unpaid|pending|not received)\b/,
  // Slowness and waiting
  /\b(takes|took)\s+(nearly|almost|over|more than)?\s*(a|an|\d+|one|two|three|four|five|ten)\s+(minutes?|hours?|days?|weeks?)\b/,
  /\b(long delay|very slow|too slow|so slow|forever to)\b/,
  /\bstill waiting\b|\bno (reply|response)\b/,
  /\b(sent|asked)\b[^.!?]{0,30}\bagain\b/,
  // Wrong results
  /\b(wrong|incorrect|damaged|missing) (item|items|product|order|size|amount|charge)\b/,
];

// A review that says the problem was put right describes a good outcome, so the rule stays out.
const resolved = /\b(fixed|resolved|sorted (it|out)|reversed|refunded (it )?(immediately|quickly|straight away|the same day))\b/;

export function findProblemPhrase(text: string): string | null {
  const normalized = text.toLowerCase().replace(/[’‘]/g, "'");
  if (resolved.test(normalized)) return null;
  for (const pattern of patterns) {
    const match = pattern.exec(normalized);
    if (match) return match[0].trim();
  }
  return null;
}
