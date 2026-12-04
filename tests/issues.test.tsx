import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FeedbackSession, useFeedbackSession } from "@/features/feedback/session";
import type { FeedbackRecord } from "@/features/feedback/validation";
import { cluster, cosine, createGroupingHandler, similarityMatrix, type GroupingEvent, type GroupingRequest } from "@/features/issues/clustering";
import { IssueExplorer } from "@/features/issues/issue-explorer";
import { DIMENSIONS, IN_PAGE_GROUPING_LIMIT, validEmbedding, type Event, type Request } from "@/features/issues/protocol";

function vector(x: number, y = 0) {
  const result = new Float32Array(DIMENSIONS);
  result[0] = x;
  result[1] = y;
  return result;
}

describe("embedding validation and cosine", () => {
  it("requires a finite normalized Float32Array of 384 components", () => {
    expect(validEmbedding(vector(0.8, 0.6))).toBe(true);
    for (const invalid of [[], new Float32Array(3), vector(0), vector(2), vector(NaN), vector(Infinity)]) {
      expect(validEmbedding(invalid)).toBe(false);
    }
  });
  it.each([
    [[1, 0], [3, 0], 1], [[1, 0], [0, 1], 0], [[1, 0], [-1, 0], -1],
    [[1, 0], [0.75, Math.sqrt(1 - 0.75 ** 2)], 0.75],
    [[], [], null], [[1], [1, 0], null], [[0], [1], null],
    [[1e-13], [1], null], [[Infinity], [1], null], [[NaN], [1], null],
  ])("computes cosine for %j and %j", (a, b, expected) => {
    const actual = cosine(a, b);
    if (expected === null) expect(actual).toBeNull();
    else expect(actual).toBeCloseTo(expected, 12);
  });
});

describe("complete-link clustering", () => {
  const point = (id: string, radians: number) => ({ id, vector: vector(Math.cos(radians), Math.sin(radians)) });
  it("leaves singletons and unrelated reviews ungrouped", () => {
    expect(cluster(similarityMatrix([point("a", 0)]), 0.75).ungrouped).toEqual(["a"]);
    expect(cluster(similarityMatrix([point("a", 0), point("b", Math.PI)]), 0.75).groups).toEqual([]);
  });
  it("includes identical embeddings, even at the boundary, and breaks ties by ID", () => {
    const result = cluster(similarityMatrix([point("b", 0), point("a", 0)]), 1);
    expect(result.groups[0]).toMatchObject({ feedbackIds: ["a", "b"], representativeId: "a", cohesion: 1 });
  });
  it("prevents chain merging, preserves IDs across input ordering, and changes groups at the cutoff", () => {
    const points = [point("a", 0), point("b", 0.45), point("c", 0.9)];
    const strict = cluster(similarityMatrix(points), 0.75);
    expect(strict.groups.map((group) => group.feedbackIds)).toEqual([["a", "b"]]);
    expect(strict.ungrouped).toEqual(["c"]);
    expect(cluster(similarityMatrix([...points].reverse()), 0.75)).toEqual(strict);
    const permissive = cluster(similarityMatrix(points), 0.60);
    expect(permissive.groups[0].representativeId).toBe("b");
    expect(permissive.groups[0].cohesion).toBeCloseTo((2 * Math.cos(0.45) + Math.cos(0.9)) / 3);
    expect(cluster(similarityMatrix(points), 0.95).groups).toHaveLength(0);
    expect(() => similarityMatrix([points[0], points[0]])).toThrow(/Duplicate/);
  });
});

const records: FeedbackRecord[] = ["Payment failed", "Charged at checkout", "Arrived at noon"].map((text, index) => ({
  id: String(index), text, originalText: text, originalRow: index + 2,
  date: "2026-11-20", source: "Portal", rating: 1, category: null,
}));
const dataset = { records, name: "synthetic.csv", size: 12 };

class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: MessageEvent<Event>) => void) | null = null;
  postMessage = vi.fn<(request: Request) => void>();
  terminate = vi.fn();
  constructor() { FakeWorker.instances.push(this); }
  emit(event: Omit<Event, "run"> | ({ type: "result"; id: string; vector: Float32Array }), prior?: number) {
    const run = prior ?? this.postMessage.mock.lastCall![0].run;
    act(() => this.onmessage?.({ data: { run, ...event } } as MessageEvent<Event>));
  }
}

beforeEach(() => {
  FakeWorker.instances = [];
  vi.stubGlobal("Worker", FakeWorker);
});
afterEach(() => vi.unstubAllGlobals());

it("rejects stale, duplicate, unknown, invalid and missing results and resets on dataset changes", () => {
  const { result } = renderHook(useFeedbackSession, { wrapper: FeedbackSession });
  act(() => result.current.setDataset(dataset));
  act(() => result.current.issues.start(records, 3));
  const worker = FakeWorker.instances[0];
  expect(worker.postMessage).toHaveBeenCalledOnce();
  act(() => worker.onmessage?.(new MessageEvent<Event>("message")));
  worker.emit({ type: "result", id: "0", vector: vector(1) }, -1);
  worker.emit({ type: "result", id: "0", vector: vector(1) });
  worker.emit({ type: "result", id: "0", vector: vector(1) });
  worker.emit({ type: "result", id: "1", vector: vector(0) });
  worker.emit({ type: "result", id: "unknown", vector: vector(1) });
  worker.emit({ type: "done" });
  expect(result.current.issues.analysis).toMatchObject({ failed: 2, embeddings: [{ id: "0" }] });
  act(() => result.current.issues.start(records, 3));
  const replacement = FakeWorker.instances[0];
  expect(replacement.postMessage.mock.lastCall?.[0].records.map(({ id }) => id)).toEqual(["1", "2"]);
  act(() => result.current.setDataset({ ...dataset, name: "replacement.csv" }));
  replacement.emit({ type: "result", id: "0", vector: vector(1) });
  expect(replacement.terminate).toHaveBeenCalledOnce();
  expect(result.current.issues.analysis).toMatchObject({ phase: "idle", embeddings: [] });
  act(() => result.current.issues.start(records, 3));
  act(() => result.current.setDataset(null));
  expect(FakeWorker.instances[1].terminate).toHaveBeenCalledOnce();
});

it("prevents concurrent models, preserves partial results on cancel, and allows retry", () => {
  const { result } = renderHook(useFeedbackSession, { wrapper: FeedbackSession });
  act(() => result.current.setDataset(dataset));
  act(() => {
    result.current.issues.start(records, 3);
    result.current.sentiment.start(records, 3);
  });
  expect(FakeWorker.instances).toHaveLength(1);
  const worker = FakeWorker.instances[0];
  worker.emit({ type: "result", id: "0", vector: vector(1) });
  act(() => result.current.issues.cancel());
  expect(worker.terminate).toHaveBeenCalledOnce();
  worker.emit({ type: "result", id: "1", vector: vector(1) });
  expect(result.current.issues.analysis).toMatchObject({ phase: "cancelled", embeddings: [{ id: "0" }] });
  act(() => result.current.issues.start(records, 3));
  FakeWorker.instances[1].emit({ type: "error" });
  expect(result.current.issues.analysis.phase).toBe("error");
  act(() => result.current.issues.start(records, 3));
  expect(FakeWorker.instances).toHaveLength(3);
});

it("reuses validated embeddings and releases the idle model before sentiment", () => {
  const { result } = renderHook(useFeedbackSession, { wrapper: FeedbackSession });
  act(() => result.current.setDataset(dataset));
  act(() => result.current.issues.start(records, 2));
  const worker = FakeWorker.instances[0];
  for (const id of ["0", "1"]) worker.emit({ type: "result", id, vector: vector(1) });
  worker.emit({ type: "done" });
  act(() => result.current.issues.start(records, 1));
  expect(worker.postMessage).toHaveBeenCalledOnce();
  expect(result.current.issues.analysis).toMatchObject({ phase: "complete", selected: 1, embeddings: [{ id: "0" }] });
  act(() => result.current.issues.start(records, 3));
  expect(worker.postMessage.mock.lastCall?.[0].records).toEqual([{ id: "2", text: records[2].text }]);
  worker.emit({ type: "result", id: "2", vector: vector(1) });
  worker.emit({ type: "done" });
  act(() => result.current.sentiment.start(records, 1));
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(FakeWorker.instances).toHaveLength(2);
});

function Harness() {
  const { setDataset } = useFeedbackSession();
  return <><button onClick={() => setDataset(dataset)}>Load records</button><IssueExplorer /></>;
}

it("announces processing and displays evidence, cutoff recalculation, filters and ungrouped records", () => {
  render(<FeedbackSession><Harness /></FeedbackSession>);
  expect(screen.getByRole("link", { name: "Go to Feedback Analysis" })).toHaveAttribute("href", "/feedback");
  fireEvent.click(screen.getByRole("button", { name: "Load records" }));
  fireEvent.click(screen.getByRole("button", { name: "Discover Feedback Groups" }));
  const worker = FakeWorker.instances[0];
  worker.emit({ type: "download" });
  expect(screen.getByRole("progressbar", { name: "Model download progress" })).toBeVisible();
  worker.emit({ type: "embed" });
  worker.emit({ type: "result", id: "0", vector: vector(1) });
  worker.emit({ type: "result", id: "1", vector: vector(0.8, 0.6) });
  worker.emit({ type: "result", id: "2", vector: vector(-1) });
  expect(screen.getByRole("progressbar", { name: "Embedding progress" })).toHaveValue(3);
  worker.emit({ type: "done" });
  expect(screen.getByText(/1 matching groups/)).toBeVisible();
  expect(screen.getByText("Sentiment unavailable")).toBeVisible();
  const evidence = screen.getByRole("button", { name: "View evidence" });
  fireEvent.click(evidence);
  expect(evidence).toHaveAttribute("aria-expanded", "true");
  const card = within(screen.getByRole("article"));
  expect(card.getByText("Charged at checkout")).toBeVisible();
  fireEvent.change(card.getByLabelText("Search supporting reviews"), { target: { value: "charged" } });
  expect(card.getByRole("region", { name: "Review evidence" })).toHaveTextContent("0.800");
  fireEvent.change(screen.getByLabelText("Group type"), { target: { value: "potential" } });
  expect(screen.getByText(/0 matching groups/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("Group type"), { target: { value: "all" } });
  fireEvent.change(screen.getByLabelText("Search review text or label"), { target: { value: "unknown" } });
  expect(screen.getByText(/0 matching groups/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("Search review text or label"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Cosine similarity cutoff"), { target: { value: "0.9" } });
  expect(screen.getByText("Unassigned Feedback (3)")).toBeVisible();
  expect(FakeWorker.instances).toHaveLength(1);
});

describe("background grouping", () => {
  const angle = (id: string, radians: number) => ({ id, vector: vector(Math.cos(radians), Math.sin(radians)) });

  it("matches in-page grouping, reports progress, and regroups without comparing again", () => {
    const sample = Array.from({ length: 120 }, (_, index) => angle(String(index).padStart(3, "0"), (index % 6) + index * 1e-3));
    const events: GroupingEvent[] = [];
    const handle = createGroupingHandler((event) => events.push(event));
    handle({ run: 1, type: "compare", embeddings: sample, threshold: 0.9, method: "average-link-v1" });
    const fractions = events.flatMap((event) => event.type === "progress" && event.stage === "compare" ? [event.fraction!] : []);
    expect(fractions[0]).toBe(0);
    expect(fractions).toEqual([...fractions].sort((a, b) => a - b));
    expect(events.at(-1)).toEqual({ run: 1, type: "result", result: cluster(similarityMatrix(sample), 0.9, "average-link-v1") });
    events.length = 0;
    handle({ run: 2, type: "group", threshold: 0.5, method: "complete-link-v1" });
    expect(events).toEqual([{ run: 2, type: "progress", stage: "group" }, { run: 2, type: "result", result: cluster(similarityMatrix(sample), 0.5, "complete-link-v1") }]);
    events.length = 0;
    createGroupingHandler((event) => events.push(event))({ run: 3, type: "group", threshold: 0.5, method: "average-link-v1" });
    expect(events).toEqual([{ run: 3, type: "error" }]);
  });

  it("groups large samples in a worker and keeps earlier groups visible while a new cutoff regroups", () => {
    const count = IN_PAGE_GROUPING_LIMIT + 1;
    const many: FeedbackRecord[] = Array.from({ length: count }, (_, index) => ({ ...records[0], id: String(index).padStart(3, "0"), originalRow: index + 2 }));
    const { result } = renderHook(useFeedbackSession, { wrapper: FeedbackSession });
    act(() => result.current.setDataset({ ...dataset, records: many }));
    act(() => result.current.issues.start(many, count));
    const embedder = FakeWorker.instances[0];
    for (const { id } of many) embedder.emit({ type: "result", id, vector: vector(Math.cos(Number(id) % 3 * 2), Math.sin(Number(id) % 3 * 2)) });
    embedder.emit({ type: "done" });
    expect(FakeWorker.instances).toHaveLength(2);
    const grouper = FakeWorker.instances[1] as unknown as { postMessage: ReturnType<typeof vi.fn<(request: GroupingRequest) => void>>; onmessage: ((event: MessageEvent<GroupingEvent>) => void) | null };
    expect(result.current.issues.result).toBeNull();
    expect(result.current.issues.grouping).toEqual({ phase: "compare", fraction: 0 });
    const handle = createGroupingHandler((data) => act(() => grouper.onmessage?.({ data } as MessageEvent<GroupingEvent>)));
    const request = grouper.postMessage.mock.lastCall![0];
    expect(request).toMatchObject({ type: "compare", threshold: 0.35, method: "average-link-v1" });
    handle(request);
    expect(result.current.issues.grouping).toBeNull();
    expect(result.current.issues.result?.groups).toHaveLength(3);
    act(() => result.current.issues.setThreshold(0.9));
    expect(grouper.postMessage.mock.lastCall![0]).toMatchObject({ type: "group", threshold: 0.9 });
    expect(result.current.issues.grouping).toEqual({ phase: "group" });
    expect(result.current.issues.result?.threshold).toBe(0.35);
    handle(grouper.postMessage.mock.lastCall![0]);
    expect(result.current.issues.result?.threshold).toBe(0.9);
    act(() => result.current.issues.setThreshold(0.5));
    act(() => grouper.onmessage?.({ data: { run: grouper.postMessage.mock.lastCall![0].run, type: "error" } } as MessageEvent<GroupingEvent>));
    expect(result.current.issues.grouping).toEqual({ phase: "error" });
    act(() => result.current.setDataset(null));
    expect(FakeWorker.instances[1].terminate).toHaveBeenCalled();
  });
});

describe("alternative linking methods", () => {
  const angle = (id: string, radians: number) => ({ id, vector: vector(Math.cos(radians), Math.sin(radians)) });
  const sample = [angle("a", 0), angle("b", 0.45), angle("c", 0.9)];

  it.each(["average-link-v1", "centroid-link-v1"] as const)("%s recalculates linkage after a merge", (method) => {
    const result = cluster(similarityMatrix(sample), 0.75, method);
    expect(result.algorithm).toBe(method);
    expect(result.groups[0].feedbackIds).toEqual(["a", "b", "c"]);
    expect(result.groups[0].representativeId).toBe("b");
    expect(cluster(similarityMatrix([...sample].reverse()), 0.75, method)).toEqual(result);
    expect(cluster(similarityMatrix(sample), 0.85, method).groups[0].feedbackIds).toEqual(["a", "b"]);
  });

  it("mutual nearest neighbors cannot chain through a shared neighbor", () => {
    const result = cluster(similarityMatrix(sample), 0.4, "mutual-nearest-v1");
    expect(result.groups.map((group) => group.feedbackIds)).toEqual([["a", "b"]]);
    expect(result.ungrouped).toEqual(["c"]);
    expect(cluster(similarityMatrix([...sample].reverse()), 0.4, "mutual-nearest-v1")).toEqual(result);
    expect(cluster(similarityMatrix(sample), 0.95, "mutual-nearest-v1").groups).toEqual([]);
  });

  it("rejects invalid cutoffs", () => {
    expect(() => cluster(similarityMatrix(sample), NaN)).toThrow(/Invalid cosine cutoff/);
  });
});

function MixedSentimentHarness() {
  const { setDataset, sentiment } = useFeedbackSession();
  const mixed = records.map((record, i) => {
    const text = ["The delivery was slow.", "The delivery was not slow at all.", "Arrived at noon"][i];
    return { ...record, text, originalText: text };
  });
  return <>
    <button onClick={() => setDataset({ ...dataset, records: mixed })}>Load mixed reviews</button>
    <button onClick={() => sentiment.start(mixed, 2)}>Run existing sentiment</button>
    <IssueExplorer />
  </>;
}

it("warns about opposite predictions without suppressing the group or its evidence", () => {
  render(<FeedbackSession><MixedSentimentHarness /></FeedbackSession>);
  fireEvent.click(screen.getByRole("button", { name: "Load mixed reviews" }));
  fireEvent.click(screen.getByRole("button", { name: "Run existing sentiment" }));
  const sentiment = FakeWorker.instances[0];
  const run = sentiment.postMessage.mock.calls[0][0].run;
  for (const [id, label] of [["0", "negative"], ["1", "positive"]]) {
    const scores = ["negative", "neutral", "positive"].map((name) => ({ label: name, score: name === label ? 1 : 0 }));
    act(() => sentiment.onmessage?.({ data: { run, type: "result", id, scores } } as unknown as MessageEvent<Event>));
  }
  sentiment.emit({ type: "done" });
  fireEvent.click(screen.getByRole("button", { name: "Discover Feedback Groups" }));
  const issues = FakeWorker.instances[1];
  issues.emit({ type: "result", id: "0", vector: vector(1) });
  issues.emit({ type: "result", id: "1", vector: vector(1) });
  issues.emit({ type: "result", id: "2", vector: vector(-1) });
  issues.emit({ type: "done" });
  expect(screen.getByText(/Mixed sentiment/)).toBeVisible();
  expect(screen.getByText(/Balanced grouping · Average-link · Cutoff 0.35/)).toBeVisible();
  expect(screen.getByText("1 of 3 analysed reviews (33%) are not in any group.")).toBeVisible();
  expect(screen.getByRole("radio", { name: /Balanced/ })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: /Tight/ }));
  expect(screen.getByText(/Tight grouping · Average-link · Cutoff 0.45/)).toBeVisible();
  fireEvent.click(screen.getByRole("radio", { name: /Broad/ }));
  expect(screen.getByText(/Broad grouping · Average-link · Cutoff 0.30/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("Grouping method"), { target: { value: "complete-link-v1" } });
  expect(screen.getByText(/Complete-link \(stricter\) · Cutoff 0.75/)).toBeVisible();
  expect(FakeWorker.instances).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "View evidence" }));
  const card = within(screen.getByRole("article"));
  expect(card.getByText("The delivery was slow.", { selector: "span" })).toBeVisible();
  expect(card.getByText("The delivery was not slow at all.")).toBeVisible();
  expect(card.getByText("Negative")).toBeVisible();
  expect(card.getByText("Positive")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Load mixed reviews" }));
  expect(screen.queryByRole("heading", { name: "Feedback groups" })).toBeNull();
});

it("groups imports with the same average-link default as the demo", () => {
  const { result } = renderHook(useFeedbackSession, { wrapper: FeedbackSession });
  act(() => result.current.setDataset(dataset, true));
  const worker = FakeWorker.instances[0];
  worker.emit({ type: "result", id: "0", vector: vector(1) });
  worker.emit({ type: "result", id: "1", vector: vector(0.6, 0.8) });
  worker.emit({ type: "result", id: "2", vector: vector(-1) });
  worker.emit({ type: "done" });
  expect(result.current.issues.method).toBe("average-link-v1");
  expect(result.current.issues.threshold).toBe(0.35);
  expect(result.current.issues.result?.groups[0].feedbackIds).toEqual(["0", "1"]);
  expect(result.current.prioritization.candidates[0].severity).toBeNull();
  act(() => result.current.issues.configureGrouping("complete-link-v1"));
  expect(result.current.issues.threshold).toBe(0.75);
  expect(result.current.issues.result?.groups).toEqual([]);
  expect(FakeWorker.instances).toHaveLength(1);
});
