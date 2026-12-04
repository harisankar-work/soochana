"use client";

import { useRef, useState } from "react";
import type { Row } from "../analytics/calculations";
import type { Candidate } from "./candidates";
import { needsReassessment } from "./candidates";
import type { Weights } from "./scoring";
import { jiraRows, queueMarkdown, suggestedPriority, teamSummary, ticketMarkdown, trackerRows, type TicketEntry } from "./ticket-export";

export function csvCell(value: unknown) {
  const text = String(value ?? "");
  const safe = /^\s*[=+\-@\t\r\n＝＋－＠]/u.test(text) || /^[\t\r\n]/u.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

// Spreadsheet-safe cells for analysis exports.
export function downloadCsv(filename: string, rows: unknown[][], cell: (value: unknown) => string = csvCell) {
  const content = rows.map((row) => row.map(cell).join(",")).join("\r\n");
  downloadFile(filename, new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }));
}

// Ticket imports keep text exactly as written. A leading apostrophe would show up in the ticket.
// Formula guards matter only for spreadsheets, so titles starting with = + - @ get a leading space instead.
export function ticketCell(value: unknown) {
  const text = String(value ?? "");
  const safe = /^[=+\-@\t\r＝＋－＠]/u.test(text) ? " " + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function exportTickets(kind: "jira" | "tracker" | "markdown", entries: TicketEntry[], imported: number, weights: Weights, datasetName?: string) {
  if (kind === "jira") return downloadCsv("soochana-jira-import.csv", jiraRows(entries, imported, weights), ticketCell);
  if (kind === "tracker") return downloadCsv("soochana-tracker-import.csv", trackerRows(entries, imported, weights), ticketCell);
  downloadFile("soochana-issues.md", new Blob([queueMarkdown(entries, imported, weights, datasetName)], { type: "text/markdown;charset=utf-8" }));
}

function downloadFile(filename: string, file: Blob) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type ExportEntry = { candidate: Candidate; observed: { evidence: Row[] }; score?: number };

export function exportIssues(entries: ExportEntry[]) {
  downloadCsv("soochana-prioritized-issues.csv", [
    ["Issue ID", "Title", "Description", "Origin", "Review", "Evidence count", "Severity", "Business impact", "Evidence confidence", "Urgency", "Effort", "Score", "Reassessment", "Illustrative demo assessments", "Rationale"],
    ...entries.map(({ candidate: c, observed, score }) => [c.id, c.title, c.description, c.origin ? "AI" : "Manual", c.review ?? "Needs review", observed.evidence.length,
      c.severity, c.impact, c.confidence, c.urgency, c.effort, score?.toFixed(2), needsReassessment(c) ? "Required" : "", c.illustrative ? "Yes" : "", c.notes]),
  ]);
}

export function exportEvidence(entries: ExportEntry[]) {
  downloadCsv("soochana-issue-evidence.csv", [
    ["Issue ID", "Issue", "CSV row", "Feedback ID", "Source", "Date", "Category", "Platform", "Customer segment", "Rating", "Sentiment", "Original feedback", "Severity", "Business impact", "Evidence confidence", "Urgency", "Effort", "Reassessment"],
    ...entries.flatMap(({ candidate: c, observed }) => (observed.evidence.length ? observed.evidence : [null]).map((row) => [
      c.id, c.title, row?.record.originalRow, row?.record.marketplace?.feedbackId, row?.record.source, row?.date, row?.record.category, row?.record.marketplace?.platform, row?.record.marketplace?.segment, row?.rating, row?.sentiment, row?.record.originalText,
      c.severity, c.impact, c.confidence, c.urgency, c.effort, needsReassessment(c) ? "Required" : "",
    ])),
  ]);
}

export function JiraDraft({ entry, imported, weights }: { entry: TicketEntry; imported: number; weights: Weights }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [priority, setPriority] = useState("");
  const draftField = useRef<HTMLTextAreaElement>(null);
  const suggested = suggestedPriority(entry.result?.total);
  function generate() {
    setDraft(ticketMarkdown(entry, imported, weights, priority || suggested));
    setNotice("");
  }

  return <div className="preview-controls priority-fields">
    <p className="import-note sm:col-span-2">Paste this into a new Jira, Linear, GitHub or Notion ticket. It includes the counts, the score in plain words and the most telling customer quotes.</p>
    <label>Jira priority to confirm <select value={priority} onChange={(event) => setPriority(event.target.value)}>
      <option value="">{suggested ? `Suggested: ${suggested}` : "Unconfirmed"}</option>{["Highest", "High", "Medium", "Low", "Lowest"].map((value) => <option key={value}>{value}</option>)}
    </select></label>
    <button className="import-button" onClick={generate}>Generate Jira-ready draft</button>
    {draft !== null && <>
      <p className="import-note sm:col-span-2">Review this draft and its feedback before sharing outside this session.</p>
      <label className="sm:col-span-2">Jira-ready description<textarea ref={draftField} rows={10} value={draft} onChange={(event) => {
        setDraft(event.target.value);
        setNotice("");
      }} /></label>
      <button className="import-button" onClick={async () => {
        try { await navigator.clipboard.writeText(draft); setNotice("Jira-ready description copied."); }
        catch {
          draftField.current?.focus();
          draftField.current?.select();
          setNotice("Clipboard unavailable. Draft text selected. Copy it manually or download the draft.");
        }
      }}>Copy Jira-ready description</button>
      <button className="import-button" onClick={() => downloadFile("soochana-jira-draft.txt", new Blob([draft], { type: "text/plain;charset=utf-8" }))}>Download draft (.txt)</button>
      <p className="sm:col-span-2" role="status">{notice}</p>
    </>}
  </div>;
}

// Copies a short update for a Slack or Teams channel or an email. Shown first so it can be checked before posting.
export function TeamSummary({ entries, imported, datasetName }: { entries: TicketEntry[]; imported: number; datasetName?: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  return <div className="preview-controls priority-fields">
    <button className="import-button" onClick={() => {
      setText(teamSummary(entries, imported, datasetName));
      setOpen(true);
      setNotice("");
    }}>{open ? "Rebuild summary" : "Write a summary for Slack, Teams or email"}</button>
    {open && <>
      <label className="sm:col-span-2">Team summary (edit before posting)<textarea ref={field} rows={12} value={text} onChange={(event) => {
        setText(event.target.value);
        setNotice("");
      }} /></label>
      <button className="import-button" onClick={async () => {
        try { await navigator.clipboard.writeText(text); setNotice("Summary copied. Paste it into Slack, Teams or an email."); }
        catch {
          field.current?.focus();
          field.current?.select();
          setNotice("Clipboard unavailable. Summary text selected. Copy it manually.");
        }
      }}>Copy summary</button>
      <p className="sm:col-span-2" role="status">{notice}</p>
    </>}
  </div>;
}
