export const MODEL_ID = "Xenova/all-MiniLM-L6-v2";
export const MODEL_REVISION = "751bff37182d3f1213fa05d7196b954e230abad9";
export const DIMENSIONS = 384;
// Grouping compares every pair of reviews in this tab, so time and memory grow with the square of the count.
// 2,000 reviews group in about 1.5 seconds; larger runs would freeze the page.
export const LIMIT = 2_000;
// One grouping default for the demo and for CSV imports. Complete-link stays available as a stricter option.
export const DEFAULT_METHOD = "average-link-v1" as const;
export const DEFAULT_THRESHOLD = 0.45;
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
