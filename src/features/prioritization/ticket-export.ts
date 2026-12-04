// Turns ranked issues into tickets for Jira, Linear, Asana, Notion, Trello and similar tools.
// Everything here is plain text built in the browser. Nothing is sent anywhere.
import type { Row } from "../analytics/calculations";
import type { Candidate } from "./candidates";
import { factorLabels, factors, frequencyBenchmark, type evidenceFor, type score, type Weights } from "./scoring";

type Observed = ReturnType<typeof evidenceFor>;
type Result = NonNullable<ReturnType<typeof score>>;
export type TicketEntry = { candidate: Candidate; observed: Observed; result?: Result; rank?: number };

export const QUOTE_LIMIT = 5;
const QUOTE_LENGTH = 280;

// Score bands for a suggested ticket priority. The PM confirms the final priority in their tool.
export function suggestedPriority(total: number | undefined) {
  if (total === undefined) return "";
  return total >= 70 ? "High" : total >= 45 ? "Medium" : "Low";
}

// One plain sentence a stakeholder can read without opening the formula.
export function explainScore(result: Result, count: number, weights: Weights) {
  const ordered = [...factors].sort((a, b) => result.contributions[b] - result.contributions[a]);
  const parts = ordered.filter((factor) => weights[factor] > 0).map((factor) => `${factorLabels[factor].toLowerCase()} ${result.contributions[factor].toFixed(1)}`);
  const frequency = count >= frequencyBenchmark ? `${count} reviews, which reaches the ${frequencyBenchmark}-review ceiling`
    : `${count} of the ${frequencyBenchmark} reviews needed for full frequency credit`;
  return `Scores ${result.total.toFixed(0)} of 100. Points by factor: ${parts.join(", ")}. Frequency is based on ${frequency}. ` +
    "Severity, business impact and evidence confidence are the reviewer's 1 to 5 ratings.";
}

// The most telling quotes first: lowest rating, then Negative sentiment, then CSV order.
export function topQuotes(evidence: Row[], limit = QUOTE_LIMIT) {
  const rank = (row: Row) => (row.rating ?? 3) * 2 + (row.sentiment === "Negative" ? 0 : 1);
  return [...evidence].sort((a, b) => rank(a) - rank(b) || a.record.originalRow - b.record.originalRow).slice(0, limit);
}

function quote(row: Row) {
  const text = row.record.originalText.replace(/\s+/g, " ").trim();
  const clipped = text.length > QUOTE_LENGTH ? `${text.slice(0, QUOTE_LENGTH - 1).trimEnd()}…` : text;
  const meta = [row.rating !== null ? `${row.rating}★` : null, row.record.source, row.date, `CSV row ${row.record.originalRow}`].filter(Boolean).join(" · ");
  return `"${clipped}" (${meta})`;
}

function share(count: number, total: number) {
  return total ? `${Math.round((count / total) * 100)}%` : "unknown share";
}

export function labelsFor(candidate: Candidate, evidence: Row[], trend?: Observed["trend"]) {
  const areas = [...new Set(evidence.flatMap(({ record }) => record.category ? [record.category] : []))];
  const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return ["customer-feedback", "soochana", ...(candidate.origin ? ["ai-grouped"] : []), ...(trend?.status === "rising" ? ["trend-rising"] : []), ...areas.map(slug).filter(Boolean)].slice(0, 6);
}

// Opening sentence when the reviewer wrote no description. It follows the group's own sentiment and ratings,
// so a mostly positive group is not exported as a reported problem.
export function feedbackTone(observed: Observed): "negative" | "mixed" | "positive" | "unknown" {
  const signals = [
    ...(observed.negativeShare !== null ? [observed.negativeShare] : []),
    ...(observed.averageRating !== null ? [(5 - observed.averageRating) / 4] : []),
  ];
  if (!signals.length) return "unknown";
  const negative = signals.reduce((sum, value) => sum + value, 0) / signals.length;
  return negative >= 0.5 ? "negative" : negative <= 0.25 ? "positive" : "mixed";
}

export function defaultDescription(observed: Observed) {
  const negative = observed.classified ? ` (${share(observed.negative, observed.classified)} negative)` : "";
  return {
    negative: "Customers report this problem in the feedback below.",
    mixed: `Customers raise this topic in the feedback below, with mixed sentiment${negative}. Check which part is a problem.`,
    positive: `Customers mention this topic in the feedback below, mostly positively${negative}. Confirm there is a problem before planning work.`,
    unknown: "Customers mention this topic in the feedback below. Sentiment and ratings are not available.",
  }[feedbackTone(observed)];
}

function provenance(candidate: Candidate) {
  if (!candidate.origin) return "";
  return candidate.review === "Reviewed" ? ". Grouped automatically, then marked as reviewed in Soochana"
    : ". Grouped automatically and not yet reviewed by a person";
}

// Ticket body. The "- " bullets render as lists in Markdown and in Jira, and read cleanly as plain text.
export function ticketBody({ candidate, observed, result }: TicketEntry, imported: number, weights: Weights, { markdown = true } = {}) {
  const bold = (text: string) => markdown ? `**${text}**` : text;
  const { evidence } = observed;
  const lines = [
    candidate.description.trim() || defaultDescription(observed),
    "",
    bold("Evidence"),
    `- ${evidence.length} reviews (${share(evidence.length, imported)} of ${imported} imported)`,
    ...(observed.classified ? [`- ${share(observed.negative, observed.classified)} negative sentiment (${observed.negative} of ${observed.classified} analysed)`] : []),
    ...(observed.averageRating !== null ? [`- Average rating ${observed.averageRating.toFixed(1)} of 5 (${observed.rated} rated)`] : []),
    `- Trend: ${observed.trend.summary}`,
    ...(observed.latest ? [`- Most recent review ${observed.latest}`] : []),
    "",
    bold("Priority"),
    result ? `- ${explainScore(result, evidence.length, weights)}` : "- Not scored yet. Rate severity, business impact and evidence confidence in Soochana.",
    ...(candidate.urgency ? [`- Urgency ${candidate.urgency} of 5`] : []),
    ...(candidate.effort ? [`- Effort ${candidate.effort} of 5`] : []),
    ...(candidate.notes.trim() ? [`- Reviewer notes: ${candidate.notes.trim()}`] : []),
    "",
    bold(`What customers said (${Math.min(QUOTE_LIMIT, evidence.length)} of ${evidence.length})`),
    ...topQuotes(evidence).map((row) => `- ${quote(row)}`),
    "",
    bold("Acceptance criteria (draft, edit before use)"),
    "- The customer scenario in the quotes above can be reproduced and is fixed.",
    "- Follow-up feedback on this topic falls after release.",
    "",
    `Source: Soochana export${provenance(candidate)}${candidate.illustrative ? ". Illustrative demo assessments" : ""}.`,
  ];
  return lines.join("\n");
}

export function ticketMarkdown(entry: TicketEntry, imported: number, weights: Weights, priority = suggestedPriority(entry.result?.total)) {
  const heading = `## ${entry.candidate.title}`;
  const meta = [entry.rank ? `Rank ${entry.rank}` : null, priority ? `Priority ${priority}` : null, `Labels: ${labelsFor(entry.candidate, entry.observed.evidence, entry.observed.trend).join(", ")}`].filter(Boolean).join(" · ");
  return `${heading}\n\n${meta}\n\n${ticketBody(entry, imported, weights)}`;
}

// The whole queue as one Markdown document, for Notion, Confluence, Linear docs or GitHub.
export function queueMarkdown(entries: TicketEntry[], imported: number, weights: Weights, datasetName = "feedback") {
  const scored = entries.filter((entry) => entry.result);
  // Table rows must be on consecutive lines; a blank line between them ends the table.
  const table = [
    "| Rank | Issue | Reviews | Trend | Score | Suggested priority |", "| --- | --- | --- | --- | --- | --- |",
    ...entries.map(({ candidate, observed, result, rank }) => `| ${rank ?? "—"} | ${candidate.title.replaceAll("|", "/")} | ${observed.evidence.length} | ${observed.trend.label} | ${result ? result.total.toFixed(0) : "Unscored"} | ${suggestedPriority(result?.total) || "—"} |`),
  ].join("\n");
  return [
    `# Customer feedback issues from ${datasetName}`,
    `${entries.length} issues, ${scored.length} scored, from ${imported} imported reviews.`,
    table,
    ...entries.map((entry) => ticketMarkdown(entry, imported, weights)),
  ].join("\n\n").replace(/\n{3,}/g, "\n\n");
}

// Jira's CSV importer needs Summary. Multi-value fields such as Labels repeat the column once per value.
export function jiraRows(entries: TicketEntry[], imported: number, weights: Weights) {
  const width = Math.max(1, ...entries.map(({ candidate, observed }) => labelsFor(candidate, observed.evidence, observed.trend).length));
  return [
    ["Summary", "Issue Type", "Priority", "Description", ...Array(width).fill("Labels")],
    ...entries.map((entry) => {
      const labels = labelsFor(entry.candidate, entry.observed.evidence, entry.observed.trend);
      return [entry.candidate.title, "Task", suggestedPriority(entry.result?.total), ticketBody(entry, imported, weights, { markdown: false }),
        ...labels, ...Array(width - labels.length).fill("")];
    }),
  ];
}

// Generic columns that Linear, Asana, Notion, monday.com, ClickUp and Trello CSV importers can map.
export function trackerRows(entries: TicketEntry[], imported: number, weights: Weights) {
  return [
    ["Title", "Description", "Priority", "Labels", "Rank", "Score", "Reviews", "Share of feedback", "Trend", "Status"],
    ...entries.map((entry) => [entry.candidate.title, ticketBody(entry, imported, weights), suggestedPriority(entry.result?.total),
      labelsFor(entry.candidate, entry.observed.evidence, entry.observed.trend).join(", "), entry.rank ?? "", entry.result?.total.toFixed(1) ?? "",
      entry.observed.evidence.length, share(entry.observed.evidence.length, imported), entry.observed.trend.label, entry.candidate.status]),
  ];
}

// A short update to paste into Slack, Microsoft Teams or an email. Plain text with numbered lines and one quote each,
// so it reads the same in every tool without relying on its formatting syntax.
export const SUMMARY_LIMIT = 5;

export function teamSummary(entries: TicketEntry[], imported: number, datasetName = "feedback", limit = SUMMARY_LIMIT) {
  const shown = entries.slice(0, limit);
  const scored = entries.some((entry) => entry.result);
  const lines = [
    `Top customer issues from ${datasetName} (${imported} reviews analysed in Soochana)`,
    "",
    ...shown.flatMap((entry, index) => {
      const { candidate, observed, result } = entry;
      const count = observed.evidence.length;
      const facts = [
        `${count} ${count === 1 ? "review" : "reviews"} (${share(count, imported)})`,
        ...(observed.averageRating !== null ? [`avg ${observed.averageRating.toFixed(1)}★`] : []),
        ...((observed.trend.status === "rising" || observed.trend.status === "falling") && observed.trend.recent && observed.trend.previous && observed.trend.unit
          ? [`${observed.trend.status}: ${observed.trend.recent.count} in the latest ${observed.trend.unit.name} vs ${observed.trend.previous.count} before`] : []),
        ...(result ? [`score ${result.total.toFixed(0)}, suggested ${suggestedPriority(result.total)} priority`] : []),
      ];
      const [top] = topQuotes(observed.evidence, 1);
      const text = top?.record.originalText.replace(/\s+/g, " ").trim() ?? "";
      const clipped = text.length > 160 ? `${text.slice(0, 159).trimEnd()}…` : text;
      return [`${index + 1}. ${candidate.title} · ${facts.join(" · ")}`, ...(clipped ? [`   “${clipped}”`] : []), ""];
    }),
    ...(entries.length > shown.length ? [`Plus ${entries.length - shown.length} more ${entries.length - shown.length === 1 ? "issue" : "issues"} in the full list.`] : []),
    scored ? "Scores and priorities are suggestions for the team to confirm." : "Issues are not scored yet, so they are listed by review count.",
  ];
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
