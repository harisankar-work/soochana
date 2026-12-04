import type { Embedding } from "./protocol";

export const METHODS = ["complete-link-v1", "average-link-v1", "centroid-link-v1", "mutual-nearest-v1"] as const;
export type Method = (typeof METHODS)[number];
const EPSILON = 1e-12;

export type IssueGroup = {
  id: string;
  feedbackIds: string[];
  representativeId: string;
  cohesion: number;
  similarities: Record<string, number>;
  labelSource: "representative";
};

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number | null {
  if (!a.length || a.length !== b.length) return null;
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    dot += x * y;
    aa += x * x;
    bb += y * y;
  }
  const normA = Math.sqrt(aa), normB = Math.sqrt(bb);
  if (!Number.isFinite(normA) || !Number.isFinite(normB) || normA <= EPSILON || normB <= EPSILON) return null;
  return Math.max(-1, Math.min(1, dot / normA / normB));
}

// onProgress receives the share of pairs compared so far, from 0 to 1.
export function similarityMatrix(embeddings: readonly Embedding[], onProgress?: (fraction: number) => void) {
  const ordered = [...embeddings].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const ids = ordered.map(({ id }) => id);
  if (new Set(ids).size !== ids.length) throw new Error("Duplicate embedding IDs.");
  const vectors = ordered.map(({ vector }) => vector);
  const dimensions = vectors[0]?.length ?? 0;
  // Same arithmetic as cosine(), with each vector's norm computed once.
  const norms = vectors.map((vector) => {
    if (!vector.length || vector.length !== dimensions) throw new Error("Invalid embedding pair.");
    let sum = 0;
    for (let i = 0; i < vector.length; i++) {
      if (!Number.isFinite(vector[i])) throw new Error("Invalid embedding pair.");
      sum += vector[i] * vector[i];
    }
    const norm = Math.sqrt(sum);
    if (!Number.isFinite(norm) || norm <= EPSILON) throw new Error("Invalid embedding pair.");
    return norm;
  });
  const scores = ordered.map(() => new Float64Array(ordered.length));
  const pairs = ordered.length * (ordered.length - 1) / 2;
  let compared = 0;
  for (let i = 0; i < ordered.length; i++) {
    if (onProgress && pairs > 0 && i % 50 === 0) onProgress(compared / pairs);
    compared += ordered.length - i - 1;
    scores[i][i] = 1;
    const a = vectors[i];
    for (let j = i + 1; j < ordered.length; j++) {
      const b = vectors[j];
      let dot = 0;
      for (let k = 0; k < dimensions; k++) dot += a[k] * b[k];
      scores[i][j] = scores[j][i] = Math.max(-1, Math.min(1, dot / norms[i] / norms[j]));
    }
  }
  return { ids, scores };
}

export function cluster({ ids, scores }: ReturnType<typeof similarityMatrix>, threshold: number, method: Method = "complete-link-v1") {
  if (!Number.isFinite(threshold) || threshold < -1 || threshold > 1) throw new Error("Invalid cosine cutoff.");
  const linkage = scores.map((row) => row.slice());
  const members = ids.map((_, i) => [i]);
  const active = ids.map((_, i) => i);
  // Centroid cosine is computed from Gram sums of the normalized member vectors.
  const gram = method === "centroid-link-v1" ? scores.map((row) => row.slice()) : null;
  const nearest = method === "mutual-nearest-v1" ? ids.map((_, left) => {
    let best = -1;
    for (let right = 0; right < ids.length; right++) {
      if (right !== left && (best < 0 || scores[left][right] > scores[left][best] + EPSILON)) best = right;
    }
    return best;
  }) : null;
  if (nearest) {
    // Disjoint reciprocal top-one pairs. Neither side can grow a chain.
    for (let left = 0; left < ids.length; left++) {
      const right = nearest[left];
      if (right > left && nearest[right] === left && scores[left][right] >= threshold - EPSILON) {
        members[left].push(right);
        active.splice(active.indexOf(right), 1);
      }
    }
  } else {
    // Sorted IDs define a stable first-pair tie break. Merging retains the smaller slot.
    // Each slot caches its best partner among later slots, so a merge rescans only the rows it affects.
    const alive = new Uint8Array(ids.length).fill(1);
    const bestScore = new Float64Array(ids.length).fill(-Infinity);
    const bestPartner = new Int32Array(ids.length).fill(-1);
    const rescan = (left: number) => {
      let partner = -1, score = -Infinity;
      const row = linkage[left];
      for (let right = left + 1; right < ids.length; right++) {
        if (alive[right] && row[right] >= threshold - EPSILON && row[right] > score + EPSILON) {
          partner = right;
          score = row[right];
        }
      }
      bestPartner[left] = partner;
      bestScore[left] = score;
    };
    for (let left = 0; left < ids.length; left++) rescan(left);
    while (active.length > 1) {
      let first = -1, second = -1, best = -Infinity;
      for (const left of active) {
        if (bestPartner[left] >= 0 && bestScore[left] > best + EPSILON) {
          first = left;
          second = bestPartner[left];
          best = bestScore[left];
        }
      }
      if (first < 0) break;
      const firstSize = members[first].length, secondSize = members[second].length;
      members[first].push(...members[second]);
      active.splice(active.indexOf(second), 1);
      if (gram) gram[first][first] += gram[second][second] + 2 * gram[first][second];
      for (const other of active) {
        if (other === first) continue;
        let score;
        if (gram) {
          gram[first][other] += gram[second][other];
          gram[other][first] = gram[first][other];
          const norm = Math.sqrt(Math.max(0, gram[first][first]) * Math.max(0, gram[other][other]));
          score = norm > EPSILON ? Math.max(-1, Math.min(1, gram[first][other] / norm)) : -Infinity;
        } else if (method === "average-link-v1") {
          score = (firstSize * linkage[first][other] + secondSize * linkage[second][other]) / (firstSize + secondSize);
        } else {
          score = Math.min(linkage[first][other], linkage[second][other]);
        }
        linkage[first][other] = linkage[other][first] = score;
      }
      alive[second] = 0;
      for (const left of active) {
        if (left === first || bestPartner[left] === first || bestPartner[left] === second ||
          (left < first && linkage[left][first] >= bestScore[left] - EPSILON)) rescan(left);
      }
    }
  }

  const groups: IssueGroup[] = [];
  const ungrouped: string[] = [];
  for (const slot of active) {
    const indices = members[slot].sort((a, b) => a - b);
    if (indices.length === 1) {
      ungrouped.push(ids[indices[0]]);
      continue;
    }
    const totals = new Map(indices.map((index) => [index, 0]));
    let sum = 0;
    for (let i = 0; i < indices.length; i++) {
      for (let j = i + 1; j < indices.length; j++) {
        const a = indices[i], b = indices[j], score = scores[a][b];
        sum += score;
        totals.set(a, totals.get(a)! + score);
        totals.set(b, totals.get(b)! + score);
      }
    }
    const representative = indices.reduce((best, index) => totals.get(index)! > totals.get(best)! + EPSILON ? index : best);
    const feedbackIds = indices.map((index) => ids[index]);
    groups.push({
      id: JSON.stringify(feedbackIds), feedbackIds, representativeId: ids[representative],
      cohesion: sum / (indices.length * (indices.length - 1) / 2),
      similarities: Object.fromEntries(indices.map((index) => [ids[index], scores[representative][index]])),
      labelSource: "representative",
    });
  }
  groups.sort((a, b) => b.feedbackIds.length - a.feedbackIds.length || (a.id < b.id ? -1 : 1));
  return { groups, ungrouped, algorithm: method, threshold };
}

export type GroupingResult = ReturnType<typeof cluster>;
export type GroupingRequest = { run: number } & (
  | { type: "compare"; embeddings: Embedding[]; threshold: number; method: Method }
  | { type: "group"; threshold: number; method: Method }
);
export type GroupingEvent = { run: number } & (
  | { type: "progress"; stage: "compare" | "group"; fraction?: number }
  | { type: "result"; result: GroupingResult }
  | { type: "error" }
);

// Runs inside grouping.worker.ts. It keeps the last similarity matrix, so a cutoff change only regroups.
export function createGroupingHandler(send: (event: GroupingEvent) => void) {
  let matrix: ReturnType<typeof similarityMatrix> | null = null;
  return (request: GroupingRequest) => {
    const { run } = request;
    try {
      if (request.type === "compare") {
        matrix = null;
        matrix = similarityMatrix(request.embeddings, (fraction) => send({ run, type: "progress", stage: "compare", fraction }));
      }
      if (!matrix) throw new Error("No similarity matrix.");
      send({ run, type: "progress", stage: "group" });
      send({ run, type: "result", result: cluster(matrix, request.threshold, request.method) });
    } catch {
      send({ run, type: "error" });
    }
  };
}
