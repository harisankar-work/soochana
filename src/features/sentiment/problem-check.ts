import prototypes from "./problem-prototypes.json";
import { DIMENSIONS, MODEL_REVISION } from "../issues/protocol";
import { OTHER_SENTENCES, PROBLEM_SENTENCES, problemMargin } from "./protocol";

function decode(sentences: readonly string[], stored: { sentences: string[]; vectors: string[] }) {
  if (stored.sentences.length !== sentences.length || stored.sentences.some((sentence, index) => sentence !== sentences[index])) {
    throw new Error("Problem-report vectors are out of date. Run scripts/embed-problem-prototypes.mjs.");
  }
  return stored.vectors.map((encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    const vector = new Float32Array(bytes.buffer);
    if (vector.length !== DIMENSIONS) throw new Error("Invalid problem-report vector.");
    return vector;
  });
}

let cached: { problems: Float32Array[]; others: Float32Array[] } | undefined;

// Stored vectors for the sentences in protocol.ts, so live runs and the prepared demo score reviews the same way.
export function problemPrototypes() {
  if (prototypes.modelRevision !== MODEL_REVISION) throw new Error("Problem-report vectors use a different model revision.");
  cached ??= { problems: decode(PROBLEM_SENTENCES, prototypes.problem), others: decode(OTHER_SENTENCES, prototypes.other) };
  return cached;
}

export function scoreProblemReport(vector: ArrayLike<number>) {
  const { problems, others } = problemPrototypes();
  return problemMargin(vector, problems, others);
}
