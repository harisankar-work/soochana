import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeRows } from "@/features/analytics/calculations";
import { FeedbackSession, useFeedbackSession } from "@/features/feedback/session";
import type { FeedbackRecord } from "@/features/feedback/validation";
import { cluster, similarityMatrix } from "@/features/issues/clustering";
import type { Event, Request } from "@/features/issues/protocol";
import { attachGroup, newCandidate, snapshotIsStale, validateCandidate, type Candidate, type Grouping } from "@/features/prioritization/candidates";
import { JiraDraft, TeamSummary, ticketCell } from "@/features/prioritization/exports";
import { defaultDescription, explainScore, jiraRows, teamSummary, queueMarkdown, ticketBody, suggestedPriority, ticketMarkdown, topQuotes, trackerRows } from "@/features/prioritization/ticket-export";
import { defaults, evidenceFor, rank, score, sensitivity, suggestAssessments, validWeights } from "@/features/prioritization/scoring";
import { trendContext } from "@/features/issues/trends";
import { PrioritizationWorkspace } from "@/features/prioritization/workspace";
import { CandidateEditor } from "@/features/prioritization/candidate-editor";
import { parsePrediction } from "@/features/sentiment/protocol";

const records: FeedbackRecord[] = [
  { id: "a", text: "Checkout fails", originalText: "Checkout fails", originalRow: 2, date: "2026-11-20", source: "App", rating: 1.5, category: null },
  { id: "b", text: "Payment freezes", originalText: "Payment freezes", originalRow: 3, date: null, source: "App", rating: null, category: null },
  { id: "c", text: "Refund pending", originalText: "Refund pending", originalRow: 4, date: "2026-10-15", source: "Support", rating: 3.5, category: null },
];
const scores = [{ label: "negative", score: 0.8 }, { label: "neutral", score: 0.1 }, { label: "positive", score: 0.1 }];
const rows = new Map(makeRows(records, [parsePrediction("a", scores)!]).map((row) => [row.record.id, row]));
const first: Candidate = { ...newCandidate("issue-a"), title: "Checkout", evidenceIds: ["a", "b", "a"], severity: 5, impact: 2, confidence: 3 };
const second: Candidate = { ...newCandidate("issue-b"), title: "Billing", evidenceIds: ["a"], severity: 2, impact: 5, confidence: 4 };
const incomplete: Candidate = { ...newCandidate("issue-c"), title: "Refund", evidenceIds: ["c"] };
const impactOnly = { frequency: 0, severity: 0, impact: 100, confidence: 0 };

it("selects the Jira draft for manual copying when clipboard access is denied", async () => {
  const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn().mockRejectedValue(new DOMException("Denied", "NotAllowedError")) },
  });
  try {
    render(<JiraDraft entry={{ candidate: first, observed: evidenceFor(first, rows, null) }} imported={3} weights={defaults} />);
    fireEvent.click(screen.getByRole("button", { name: "Generate Jira-ready draft" }));
    const draft = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Jira-ready description" });
    fireEvent.change(draft, { target: { value: "My edited issue description" } });
    fireEvent.click(screen.getByRole("button", { name: "Copy Jira-ready description" }));
    await screen.findByText(/Draft text selected/);
    expect(document.activeElement).toBe(draft);
    expect(draft.selectionStart).toBe(0);
    expect(draft.selectionEnd).toBe(draft.value.length);
  } finally {
    if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});

it("shows the team summary for review and copies it", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  try {
    render(<TeamSummary entries={[{ candidate: first, observed: evidenceFor(first, rows, null) }]} imported={3} datasetName="reviews.csv" />);
    fireEvent.click(screen.getByRole("button", { name: "Write a summary for Slack, Teams or email" }));
    const field = screen.getByRole<HTMLTextAreaElement>("textbox", { name: /Team summary/ });
    expect(field.value).toContain("1. Checkout · 2 reviews (67%)");
    fireEvent.click(screen.getByRole("button", { name: "Copy summary" }));
    await screen.findByText(/Summary copied/);
    expect(writeText).toHaveBeenCalledWith(field.value);
  } finally {
    if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});

describe("ticket exports", () => {
  const observed = evidenceFor(first, rows, null);
  const result = score(first, observed.evidence.length, defaults)!;
  const entry = { candidate: { ...first, description: "Customers cannot pay.", notes: "Seen in support too" }, observed, result, rank: 1 };

  it("explains the score in plain words with each factor's points", () => {
    const text = explainScore(result, 2, defaults);
    expect(text).toMatch(new RegExp(`^Scores ${result.total.toFixed(0)} of 100\\.`));
    expect(text).toContain("2 of the 20 reviews needed for full frequency credit");
    expect(text).toContain(`severity ${result.contributions.severity.toFixed(1)}`);
  });

  it("suggests a priority band from the score", () => {
    expect([suggestedPriority(80), suggestedPriority(50), suggestedPriority(10), suggestedPriority(undefined)]).toEqual(["High", "Medium", "Low", ""]);
  });

  it("puts the most telling quotes first", () => {
    expect(topQuotes(observed.evidence).map(({ record }) => record.id)).toEqual(["a", "b"]);
  });

  it("builds a ticket with evidence counts, the score, quotes and labels", () => {
    const text = ticketMarkdown(entry, 3, defaults);
    expect(text).toContain("## Checkout");
    expect(text).toContain("- 2 reviews (67% of 3 imported)");
    expect(text).toContain('- "Checkout fails" (1.5★ · App · 2026-11-20 · CSV row 2)');
    expect(text).toContain("Reviewer notes: Seen in support too");
    expect(text).toContain("Labels: customer-feedback, soochana");
  });

  it("writes Jira rows with Summary and repeated Labels columns and plain-text descriptions", () => {
    const [header, row] = jiraRows([entry], 3, defaults);
    expect(header.slice(0, 4)).toEqual(["Summary", "Issue Type", "Priority", "Description"]);
    expect(header.slice(4).every((column) => column === "Labels")).toBe(true);
    expect(row[0]).toBe("Checkout");
    expect(row[3]).not.toContain("**");
    expect(row.length).toBe(header.length);
  });

  it("writes generic tracker rows and a Markdown queue", () => {
    const [header, row] = trackerRows([entry], 3, defaults);
    expect(header[0]).toBe("Title");
    expect(row[0]).toBe("Checkout");
    expect(queueMarkdown([entry], 3, defaults, "reviews.csv")).toContain("| 1 | Checkout | 2 |");
  });

  it("writes a short plain-text summary for Slack, Teams or email", () => {
    const entries = Array.from({ length: 7 }, (_, index) => ({ ...entry, rank: index + 1, candidate: { ...entry.candidate, title: `Issue ${index + 1}` } }));
    const text = teamSummary(entries, 3, "reviews.csv");
    expect(text.split("\n")[0]).toBe("Top customer issues from reviews.csv (3 reviews analysed in Soochana)");
    expect(text).toContain(`1. Issue 1 · 2 reviews (67%) · avg 1.5★ · score ${result.total.toFixed(0)}, suggested ${suggestedPriority(result.total)} priority`);
    expect(text).toContain("   “Checkout fails”");
    expect(text).toContain("5. Issue 5");
    expect(text).not.toContain("6. Issue 6");
    expect(text).toContain("Plus 2 more issues in the full list.");
    expect(text).not.toMatch(/\*\*|##/);
    expect(teamSummary([{ ...entry, result: undefined }], 3)).toContain("not scored yet");
  });

  it("keeps the Markdown summary table on consecutive lines so it renders", () => {
    const text = queueMarkdown([entry, { ...entry, rank: 2 }], 3, defaults, "reviews.csv");
    expect(text).toContain("| Rank | Issue | Reviews | Trend | Score | Suggested priority |\n| --- | --- | --- | --- | --- | --- |\n| 1 | Checkout | 2 |");
    expect(text).toMatch(/\| 1 \| Checkout[^\n]*\n\| 2 \| Checkout/);
  });

  it("opens a ticket with wording that matches the group's sentiment", () => {
    const base = { ...observed, classified: 6, negative: 0, negativeShare: 0, averageRating: null };
    expect(defaultDescription({ ...base, negative: 5, negativeShare: 5 / 6 })).toBe("Customers report this problem in the feedback below.");
    expect(defaultDescription({ ...base, negative: 1, negativeShare: 1 / 6, averageRating: 4.5 })).toMatch(/^Customers mention this topic .* mostly positively \(17% negative\)/);
    expect(defaultDescription({ ...base, negative: 2, negativeShare: 2 / 6 })).toMatch(/mixed sentiment \(33% negative\)/);
    expect(defaultDescription({ ...base, classified: 0, negativeShare: null })).toMatch(/not available/);
    expect(ticketBody({ ...entry, candidate: first }, 3, defaults)).toMatch(/^Customers report this problem/);
  });

  it("says whether an automatically grouped issue was reviewed by a person", () => {
    const origin = { groupId: "g", method: "average-link-v1" as const, threshold: 0.35, representativeId: "a", populationIds: ["a", "b"] };
    expect(ticketBody({ ...entry, candidate: { ...entry.candidate, origin } }, 3, defaults)).toContain("Grouped automatically and not yet reviewed by a person");
    expect(ticketBody({ ...entry, candidate: { ...entry.candidate, origin, review: "Reviewed" } }, 3, defaults)).toContain("then marked as reviewed in Soochana");
    expect(ticketBody(entry, 3, defaults)).not.toContain("Grouped automatically");
  });

  it("keeps ticket text readable while defusing spreadsheet formulas", () => {
    expect(ticketCell("=1+1 Problem")).toBe('" =1+1 Problem"');
    expect(ticketCell('Say "hi"')).toBe('"Say ""hi"""');
  });
});

describe("suggested starting scores", () => {
  it("suggests severity from sentiment and ratings and confidence from review count, never business impact", () => {
    const observed = evidenceFor(first, rows, null);
    const suggested = suggestAssessments(observed);
    // 100% negative and an average rating of 1.5 map to the top of the severity scale.
    expect(suggested).toMatchObject({ severity: 5, confidence: 2 });
    expect(suggested).not.toHaveProperty("impact");
    expect(suggested.reasons.join(" ")).toMatch(/Business impact: not suggested/);
    const many = Array.from({ length: 12 }, () => observed.evidence[0]);
    expect(suggestAssessments({ ...observed, evidence: many, negative: 0, negativeShare: 0, averageRating: 5 })).toMatchObject({ severity: 1, confidence: 4 });
    expect(suggestAssessments({ ...observed, negativeShare: null, averageRating: null }).severity).toBeNull();
  });
});

describe("priority scoring", () => {
  it("reconciles duplicate evidence, missing data, and exact weighted contributions", () => {
    const observed = evidenceFor(first, rows, null);
    expect(observed).toMatchObject({ evidence: expect.any(Array), classified: 1, negative: 1, negativeShare: 1, rated: 1, averageRating: 1.5, dated: 1, latest: "2026-11-20", trend: expect.objectContaining({ status: "unavailable" }) });
    expect(observed.evidence.map(({ record }) => record.originalRow)).toEqual([2, 3]);
    expect(score(first, observed.evidence.length, defaults)).toEqual({
      values: { frequency: 10, severity: 100, impact: 25, confidence: 50 },
      contributions: { frequency: 3, severity: 30, impact: 6.25, confidence: 7.5 }, total: 46.75,
    });
    expect(score(second, 1, defaults)?.total).toBe(45.25);
    expect(score(incomplete, 1, defaults)).toBeNull();
    expect(evidenceFor(incomplete, rows, null).negativeShare).toBeNull();
  });

  it("validates weights, bounds scores and rejects incomplete or invalid assessments", () => {
    expect(validWeights(defaults)).toBe(true);
    for (const frequency of [35, -1, NaN, Infinity]) expect(validWeights({ ...defaults, frequency })).toBe(false);
    expect(score(first, 0, defaults)).toBeNull();
    expect(score(first, 2, { ...defaults, frequency: 35 })).toBeNull();
    expect(score({ ...first, impact: 5, confidence: 5 }, 100, defaults)?.total).toBe(100);
    expect(score({ ...first, severity: 1, impact: 1, confidence: 1 }, 1, impactOnly)?.total).toBe(0);
    expect(validateCandidate({ ...first, severity: 8 as 5 }, new Set(rows.keys()))).toMatch(/whole numbers/);
    expect(validateCandidate({ ...first, evidenceIds: ["missing"] }, new Set(rows.keys()))).toMatch(/no longer exists/);
  });

  it("reverses rank under alternative weights and breaks ties by evidence then stable ID", () => {
    const input = [
      { candidate: first, count: 2, missing: 0 }, { candidate: second, count: 1, missing: 0 },
      { candidate: incomplete, count: 1, missing: 0 }, { candidate: first, count: 1, missing: 1 },
    ];
    const baseline = rank(input, defaults);
    const alternative = rank(input, impactOnly);
    expect(baseline.map(({ id, result }) => [id, result.total])).toEqual([["issue-a", 46.75], ["issue-b", 45.25]]);
    expect(alternative.map(({ id, result }) => [id, result.total])).toEqual([["issue-b", 100], ["issue-a", 25]]);
    expect(sensitivity(alternative[0].result, baseline[1].result)).toEqual({ factor: "impact", delta: 75 });
    const tied = [{ candidate: { ...first, id: "z" }, count: 5, missing: 0 }, { candidate: first, count: 4, missing: 0 }, { candidate: { ...first, id: "a" }, count: 4, missing: 0 }];
    expect(rank(tied, impactOnly).map(({ id }) => id)).toEqual(["z", "a", "issue-a"]);
  });

  it("preserves provenance and detects changed group settings, evidence population, and missing group", () => {
    const result = cluster(similarityMatrix([{ id: "a", vector: Float32Array.of(1, 0) }, { id: "b", vector: Float32Array.of(1, 0) }]), 0.75);
    const grouping: Grouping = { groups: result.groups, method: result.algorithm, threshold: result.threshold, populationIds: ["b", "a"] };
    const attached = attachGroup(first, result.groups[0], grouping);
    expect(attached.evidenceIds).toEqual(["a", "b"]);
    expect(attached.origin).toMatchObject({ representativeId: "a", method: "complete-link-v1", threshold: 0.75, populationIds: ["a", "b"] });
    const snapshot = attached.origin!;
    expect(snapshotIsStale(snapshot, grouping)).toBe(false);
    expect(snapshotIsStale(snapshot, { ...grouping, threshold: 0.8 })).toBe(true);
    expect(snapshotIsStale(snapshot, { ...grouping, populationIds: ["a", "b", "c"] })).toBe(true);
    expect(snapshotIsStale(snapshot, { ...grouping, groups: [] })).toBe(true);
    expect(snapshotIsStale(snapshot, null)).toBe(true);
  });

  it("adds the trend to evidence, tickets and tracker rows", () => {
    // About 14 weeks of steady background feedback, with an issue that jumps in the latest week.
    const background = Array.from({ length: 300 }, (_, index) => ({ ...records[0], id: `bg${index}`, date: new Date(Date.UTC(2026, 7, 13) + Math.floor(index / 3) * 86_400_000).toISOString().slice(0, 10) }));
    const issue = [...Array.from({ length: 10 }, (_, index) => `2026-11-${14 + (index % 7)}`), "2026-11-08"].map((date, index) => ({ ...records[0], id: `i${index}`, date }));
    const all = makeRows([...background, ...issue], []);
    const datedRows = new Map(all.map((row) => [row.record.id, row]));
    const candidate = { ...first, evidenceIds: issue.map(({ id }) => id) };
    const observed = evidenceFor(candidate, datedRows, trendContext(all.map(({ date }) => date)));
    expect(observed.trend).toMatchObject({ status: "rising", recent: { count: 10, total: 31 }, previous: { count: 1, total: 22 } });
    const entry = { candidate, observed };
    expect(ticketBody(entry, all.length, defaults)).toContain("- Trend: Rising. 10 reviews in the week to 2026-11-20 (32% of feedback), 1 in the week before (5%).");
    const [header, row] = trackerRows([entry], all.length, defaults);
    expect(row[header.indexOf("Trend")]).toBe("Rising");
    expect(jiraRows([entry], all.length, defaults)[1]).toContain("trend-rising");
    expect(teamSummary([entry], all.length)).toContain("rising: 10 in the latest week vs 1 before");
  });
});

class WorkerBoundary {
  static latest: WorkerBoundary;
  onmessage: ((event: MessageEvent<Event>) => void) | null = null;
  postMessage = vi.fn<(request: Request) => void>();
  terminate = vi.fn();
  constructor() { WorkerBoundary.latest = this; }
}

afterEach(() => vi.unstubAllGlobals());

function Harness() {
  const { setDataset, issues, sentiment } = useFeedbackSession();
  return <>
    <button onClick={() => setDataset({ records, name: "sample.csv", size: 20 })}>Load dataset</button>
    <button onClick={() => setDataset({ records: records.slice(2), name: "replacement.csv", size: 10 })}>Replace dataset</button>
    <button onClick={() => setDataset(null)}>Clear dataset</button>
    <button onClick={() => issues.start(records, 2)}>Discover test groups</button>
    <button onClick={() => issues.setThreshold(0.8)}>Change grouping</button>
    <button onClick={() => sentiment.start(records, 2)}>Analyse test sentiment</button>
    <PrioritizationWorkspace />
  </>;
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}
function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
}

it("curates, validates, scores, edits and confirms removal of an issue without loading a model", () => {
  render(<FeedbackSession><Harness /></FeedbackSession>);
  expect(screen.getByRole("link", { name: "Go to Feedback Analysis" })).toHaveAttribute("href", "/feedback");
  click("Load dataset");
  click("Add Manual Issue");
  click("Save issue");
  expect(screen.getByRole("alert")).toHaveTextContent("Enter an issue title");
  change("Issue title", "Checkout");
  change("Search imported reviews", "Checkout");
  expect(screen.queryByRole("checkbox", { name: "Include CSV row 3" })).toBeNull();
  fireEvent.click(screen.getByRole("checkbox", { name: "Include CSV row 2" }));
  change("Search imported reviews", "Payment");
  fireEvent.click(screen.getByRole("checkbox", { name: "Include CSV row 3" }));
  click("Save issue");
  expect(screen.getByRole("table", { name: "Unscored issues" })).toHaveTextContent("Checkout");
  click("Edit issue and assessments");
  change("Severity", "5");
  change("Business impact", "2");
  change("Evidence confidence", "3");
  change("Investigation status", "Under investigation");
  change("Reviewer rationale", "Inspect payment logs.");
  click("Cancel editing");
  click("Keep editing");
  click("Save issue");
  expect(screen.getByRole("table", { name: "Scored issues" })).toHaveTextContent("46.75");
  expect(screen.getByText("46.75 / 100")).toBeVisible();
  expect(screen.getByText(/Inspect payment logs/)).toBeVisible();
  change("Frequency weight (%)", "10");
  expect(screen.getByRole("alert")).toHaveTextContent("Rankings are hidden");
  expect(screen.queryByRole("table", { name: "Scored issues" })).toBeNull();
  click("Reset to Defaults");
  click("Edit issue and assessments");
  fireEvent.click(screen.getByRole("checkbox", { name: "Include CSV row 3" }));
  click("Save issue");
  expect(screen.getByText(/Evidence changed. Reassess/)).toBeVisible();
  expect(screen.queryByRole("table", { name: "Scored issues" })).toBeNull();
  click("Edit issue and assessments");
  fireEvent.click(screen.getByRole("checkbox", { name: "Confirm assessments for the updated evidence" }));
  click("Save issue");
  expect(screen.getByRole("table", { name: "Scored issues" })).toHaveTextContent("45.25");
  click("Remove issue");
  click("Keep issue");
  expect(screen.getByRole("button", { name: "View Checkout" })).toBeVisible();
  click("Remove issue");
  click("Confirm issue removal");
  expect(screen.getByText(/No issues in the queue/)).toBeVisible();
});

it("shows real references from worker results, retains stale evidence, reconciles explicitly and resets on replacement", () => {
  vi.stubGlobal("Worker", WorkerBoundary);
  render(<FeedbackSession><Harness /></FeedbackSession>);
  click("Load dataset");
  click("Discover test groups");
  const worker = WorkerBoundary.latest;
  const { run } = worker.postMessage.mock.calls[0][0];
  const vector = new Float32Array(384);
  vector[0] = 1;
  act(() => {
    for (const id of ["a", "b"]) worker.onmessage?.({ data: { run, type: "result", id, vector } } as MessageEvent<Event>);
    worker.onmessage?.({ data: { run, type: "done" } } as MessageEvent<Event>);
  });
  fireEvent.click(within(screen.getByRole("table", { name: "Unscored issues" })).getByRole("button", { name: /^View / }));
  click("Edit issue and assessments");
  expect(screen.getByText(/CSV row 2 · App/)).toBeVisible();
  click("Save issue");
  expect(screen.getByText(/Cutoff 0.35 · 2 of 3 imported/)).toBeVisible();
  click("Analyse test sentiment");
  const sentiment = WorkerBoundary.latest;
  const sentimentRun = sentiment.postMessage.mock.calls[0][0].run;
  act(() => sentiment.onmessage?.({ data: { run: sentimentRun, type: "result", id: "a", scores } } as unknown as MessageEvent<Event>));
  expect(screen.getByText("1 negative · 1 of 2 classified")).toBeVisible();
  click("Change grouping");
  expect(screen.getByText(/Grouping snapshot may be stale/)).toBeVisible();
  expect(within(screen.getByRole("table", { name: "Original feedback evidence" })).getByText("Payment freezes")).toBeVisible();
  click("Review grouping snapshot");
  change("Current group", JSON.stringify(["a", "b"]));
  click("Review selected group");
  expect(screen.getByText(/Cutoff 0.35 · 2 of 3 imported/)).toBeVisible();
  click("Save issue");
  expect(screen.getByText(/Cutoff 0.80 · 2 of 3 imported/)).toBeVisible();
  expect(screen.queryByText(/Grouping snapshot may be stale/)).toBeNull();
  click("Replace dataset");
  expect(screen.getByText(/No issues in the queue/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Add Discovered Group" })).toBeNull();
  click("Clear dataset");
  expect(screen.getByRole("heading", { name: "Import feedback to prioritize issues" })).toBeVisible();
});

it("offers suggested starting scores in the editor and fills only severity and confidence", () => {
  const update = vi.fn();
  const draft = { ...first, evidenceIds: ["a", "b"], severity: null, impact: null, confidence: null };
  render(<CandidateEditor draft={draft} rows={[...rows.values()]} sources={[]} update={update} save={vi.fn()} close={vi.fn()} />);
  expect(screen.getByRole("group", { name: "Suggested starting scores" })).toHaveTextContent("They are suggestions, not judgements");
  fireEvent.click(screen.getByRole("button", { name: "Use suggested severity and confidence" }));
  expect(update).toHaveBeenCalledWith(expect.objectContaining({ severity: 5, confidence: 2, impact: null }));
});
