export const MODEL_ID = "Xenova/all-MiniLM-L6-v2";
export const MODEL_REVISION = "751bff37182d3f1213fa05d7196b954e230abad9";
export const DIMENSIONS = 384;
// Grouping compares every pair of reviews, so time and memory grow with the square of the count.
// Large samples group in a background worker: 5,000 reviews take about 10 seconds and 400 MiB there.
export const LIMIT = 5_000;
// Samples up to this size group in the page itself, which takes well under 0.1 seconds.
export const IN_PAGE_GROUPING_LIMIT = 250;
// One grouping default for the demo and for CSV imports. Complete-link stays available as a stricter option.
export const DEFAULT_METHOD = "average-link-v1" as const;
// Plain-language average-link cutoffs. On seven labelled sets (README "Evaluation"), reviews and tickets did best
// near 0.30 to 0.35, while short templated queries did best at 0.45, where 60 to 70% of reviews stayed ungrouped.
// 0.40 was a dip on most sets, so it is not offered. No single cutoff is right for every dataset.
export const GROUPING_PRESETS = [
  { key: "broad", label: "Broad", threshold: 0.30, hint: "Groups the most feedback. Expect some groups that mix topics." },
  { key: "balanced", label: "Balanced", threshold: 0.35, hint: "The default. A middle ground between coverage and clean groups." },
  { key: "tight", label: "Tight", threshold: 0.45, hint: "Fewer, cleaner groups. Much more feedback is left ungrouped." },
] as const;
export const DEFAULT_THRESHOLD = 0.35;
export const COMPLETE_LINK_THRESHOLD = 0.75;

export type Embedding = { id: string; vector: Float32Array };
export type Request = { run: number; records: { id: string; text: string }[] };
export type Event = { run: number } & (
  | { type: "download"; progress?: number }
  | { type: "initialize" | "embed" | "done" | "error" }
  | { type: "result"; id: string; vector: Float32Array }
  | { type: "row-error"; id: string }
);

export function validEmbedding(vector: unknown): vector is Float32Array {
  if (!(vector instanceof Float32Array) || vector.length !== DIMENSIONS) return false;
  const norm = Math.hypot(...vector);
  return Number.isFinite(norm) && Math.abs(norm - 1) <= 0.001;
}
