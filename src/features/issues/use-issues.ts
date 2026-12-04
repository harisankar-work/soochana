"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cluster, cosine, similarityMatrix, type GroupingEvent, type GroupingRequest, type GroupingResult } from "./clustering";
import type { FeedbackRecord } from "../feedback/validation";
import { COMPLETE_LINK_THRESHOLD, DEFAULT_METHOD, DEFAULT_THRESHOLD, IN_PAGE_GROUPING_LIMIT, LIMIT, validEmbedding, type Embedding, type Event, type Request } from "./protocol";

type Analysis = {
  phase: "idle" | "preparing" | "download" | "initialize" | "embed" | "complete" | "cancelled" | "error";
  selected: number;
  failed: number;
  embeddings: Embedding[];
  analysedIds: string[];
  progress?: number;
};

type GroupingMode = "complete-link-v1" | "average-link-v1";
// Demo and CSV imports share one default: average-link at the Balanced cutoff.
export const groupingDefaults = { "complete-link-v1": COMPLETE_LINK_THRESHOLD, "average-link-v1": DEFAULT_THRESHOLD } as const;

export type GroupingStatus =
  | { phase: "compare"; fraction: number }
  | { phase: "group" }
  | { phase: "error" };
// Each piece of grouping state records the embeddings it describes, so stale state is ignored.
type Grouped = { vectors: Embedding[]; result: GroupingResult };
type Progress = { vectors: Embedding[]; status: GroupingStatus };

const idle: Analysis = { phase: "idle", selected: 0, failed: 0, embeddings: [], analysedIds: [] };

function observe(worker: Worker, message: (event: MessageEvent<Event>) => void, error: () => void) {
  worker.onmessage = message;
  worker.onerror = error;
  worker.onmessageerror = error;
}

export function useIssues() {
  const [analysis, setAnalysis] = useState(idle);
  const [method, setMethod] = useState<GroupingMode>(DEFAULT_METHOD);
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD);
  const current = useRef<Worker | null>(null);
  const sequence = useRef(0);
  const active = useRef(false);
  const source = useRef<FeedbackRecord[] | null>(null);
  const cache = useRef(new Map<string, Embedding>());
  const grouper = useRef<{ worker: Worker; run: number; vectors: Embedding[] } | null>(null);
  const [grouped, setGrouped] = useState<Grouped | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    const embeddings = cache.current;
    return () => {
      current.current?.terminate();
      current.current = null;
      grouper.current?.worker.terminate();
      grouper.current = null;
      active.current = false;
      source.current = null;
      embeddings.clear();
    };
  }, []);

  function stop() {
    sequence.current++;
    active.current = false;
    current.current?.terminate();
    current.current = null;
  }

  // Frees the background similarity matrix, which can hold hundreds of MiB.
  function stopGrouping() {
    grouper.current?.worker.terminate();
    grouper.current = null;
    setGrouped(null);
    setProgress(null);
  }

  function reset() {
    stop();
    stopGrouping();
    source.current = null;
    cache.current.clear();
    setAnalysis(idle);
    configureGrouping(DEFAULT_METHOD);
  }

  function seed(records: FeedbackRecord[], embeddings: Embedding[], next: GroupingMode) {
    stop();
    stopGrouping();
    source.current = records;
    cache.current.clear();
    for (const item of embeddings) cache.current.set(item.id, item);
    configureGrouping(next);
    setAnalysis({ ...idle, phase: "complete", selected: embeddings.length, embeddings, analysedIds: embeddings.map(({ id }) => id) });
  }

  function configureGrouping(next: GroupingMode) {
    setMethod(next);
    setThreshold(groupingDefaults[next]);
  }

  function cancel() {
    if (!active.current) return;
    stop();
    setAnalysis((previous) => ({ ...previous, phase: "cancelled", progress: undefined }));
  }

  function start(records: FeedbackRecord[], count: number) {
    if (active.current || !Number.isInteger(count) || count < 1 || count > Math.min(LIMIT, records.length)) return;
    if (records !== source.current) {
      source.current = records;
      cache.current.clear();
    }
    stopGrouping();
    const run = ++sequence.current;
    const analysedIds = [...cache.current.keys()];
    const selected = records.slice(0, count);
    const reused = selected.flatMap(({ id }) => {
      const embedding = cache.current.get(id);
      return embedding ? [embedding] : [];
    });
    const inputs = selected.filter(({ id }) => !cache.current.has(id)).map(({ id, text }) => ({ id, text }));
    if (!inputs.length) {
      setAnalysis({ ...idle, phase: "complete", selected: count, embeddings: reused, analysedIds });
      return;
    }
    const pending = new Set(inputs.map(({ id }) => id));
    active.current = true;
    setAnalysis({ ...idle, phase: "preparing", selected: count, embeddings: reused, analysedIds });
    function fail() {
      if (run !== sequence.current || !active.current) return;
      stop();
      setAnalysis((previous) => ({ ...previous, phase: "error", progress: undefined }));
    }
    try {
      if (typeof WebAssembly === "undefined") throw new Error("WebAssembly is unavailable");
      const worker = current.current ?? new Worker(new URL("./embeddings.worker.ts", import.meta.url), { type: "module" });
      current.current = worker;
      observe(worker, ({ data }) => {
        if (data?.run !== run || sequence.current !== run || !active.current) return;
        if (data.type === "error") {
          fail();
        } else if (data.type === "done") {
          active.current = false;
          setAnalysis((previous) => ({ ...previous, phase: "complete", failed: previous.failed + pending.size }));
        } else if (data.type === "result" || data.type === "row-error") {
          if (!pending.delete(data.id)) return;
          const vector = data.type === "result" && validEmbedding(data.vector) ? data.vector : null;
          const embedding = vector ? { id: data.id, vector } : null;
          if (embedding) cache.current.set(data.id, embedding);
          setAnalysis((previous) => embedding
            ? { ...previous, embeddings: [...previous.embeddings, embedding], analysedIds: [...previous.analysedIds, embedding.id] }
            : { ...previous, failed: previous.failed + 1 });
        } else if (data.type === "download" || data.type === "initialize" || data.type === "embed") {
          const phase = data.type;
          setAnalysis((previous) => ({ ...previous, phase, progress: data.type === "download" && typeof data.progress === "number" && Number.isFinite(data.progress) && data.progress >= 0 && data.progress <= 100 ? data.progress : undefined }));
        }
      }, fail);
      worker.postMessage({ run, records: inputs } satisfies Request);
    } catch {
      fail();
    }
  }

  function releaseIdleWorker() {
    if (active.current) return false;
    stop();
    return true;
  }

  const busy = ["preparing", "download", "initialize", "embed"].includes(analysis.phase);
  const vectors = busy ? null : analysis.embeddings;
  const inPage = vectors !== null && vectors.length > 0 && vectors.length <= IN_PAGE_GROUPING_LIMIT;
  const matrix = useMemo(() => inPage ? similarityMatrix(vectors) : null, [inPage, vectors]);
  const pageResult = useMemo(() => matrix ? cluster(matrix, threshold, method) : null, [matrix, threshold, method]);

  // Larger samples compare and group in a background worker, so the page stays responsive.
  useEffect(() => {
    if (!vectors || vectors.length <= IN_PAGE_GROUPING_LIMIT) return;
    const previous = grouper.current;
    const compare = previous?.vectors !== vectors;
    const run = (previous?.run ?? 0) + 1;
    const report = (status: GroupingStatus) => setProgress({ vectors, status });
    let target: Worker;
    try {
      target = previous?.worker ?? new Worker(new URL("./grouping.worker.ts", import.meta.url), { type: "module" });
    } catch {
      grouper.current = null;
      queueMicrotask(() => report({ phase: "error" }));
      return;
    }
    grouper.current = { worker: target, run, vectors };
    const fail = () => {
      if (grouper.current?.worker !== target || grouper.current.run !== run) return;
      target.terminate();
      grouper.current = null;
      report({ phase: "error" });
    };
    target.onmessage = ({ data }: MessageEvent<GroupingEvent>) => {
      if (grouper.current?.worker !== target || data?.run !== run) return;
      if (data.type === "error") fail();
      else if (data.type === "result") setGrouped({ vectors, result: data.result });
      else report(data.stage === "compare" ? { phase: "compare", fraction: data.fraction ?? 0 } : { phase: "group" });
    };
    target.onerror = fail;
    target.onmessageerror = fail;
    target.postMessage((compare
      ? { run, type: "compare", embeddings: vectors, threshold, method }
      : { run, type: "group", threshold, method }) satisfies GroupingRequest);
  }, [vectors, threshold, method]);

  // While a new cutoff regroups, the previous groups for the same reviews stay visible.
  const background = !inPage && vectors?.length && grouped?.vectors === vectors ? grouped.result : null;
  const result = inPage ? pageResult : background;
  const settled = background?.threshold === threshold && background.algorithm === method;
  const failed = progress?.vectors === vectors && progress.status.phase === "error";
  const grouping: GroupingStatus | null = inPage || !vectors?.length || (settled && !failed) ? null
    : progress?.vectors === vectors ? progress.status
    : background ? { phase: "group" } : { phase: "compare", fraction: 0 };

  function matchAssignments(rowIds: string[], candidates: { id: string; evidenceIds: string[] }[]) {
    const byId = cache.current;
    const evidence = candidates.flatMap(({ id: issueId, evidenceIds }) =>
      evidenceIds.flatMap((id) => {
        const item = byId.get(id);
        return item ? [{ issueId, vector: item.vector }] : [];
      }));
    return rowIds.flatMap((id) => {
      const embedding = byId.get(id);
      if (!embedding) return [];
      let best: { issueId: string; score: number } | null = null;
      for (const { issueId, vector } of evidence) {
        const score = cosine(embedding.vector, vector);
        if (score !== null && (!best || score > best.score)) best = { issueId, score };
      }
      return best && best.score >= 0.60 ? [{ id, ...best }] : [];
    });
  }

  return { analysis, matchAssignments, method, configureGrouping, threshold, setThreshold, start, seed, cancel, reset, result, busy, grouping, releaseIdleWorker };
}
