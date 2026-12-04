import type { CsvRow, ParsedCsv } from "./csv";

export const MAX_TEXT_LENGTH = 10_000;

export const fields = [
  { key: "text", label: "Feedback text", aliases: ["review", "review_text", "review_body", "review_content", "feedback", "feedback_text", "text", "body", "content", "comment", "comments", "message", "ticket_description", "description", "details", "verbatim", "first_message", "conversation_first_message"] },
  { key: "title", label: "Title or subject", aliases: ["title", "subject", "review_title", "ticket_subject", "conversation_title"] },
  { key: "date", label: "Date", aliases: ["date", "created", "created_at", "created_date", "created_time", "created_at_utc", "timestamp", "submitted_at", "submit_date_utc", "submission_date", "date_submitted", "response_date", "review_date", "review_created_utc", "review_submit_date_and_time"] },
  { key: "source", label: "Source", aliases: ["source", "channel", "platform", "via", "source_of_review"] },
  { key: "rating", label: "Rating", aliases: ["rating", "stars", "star_rating", "score", "review_stars"] },
  { key: "category", label: "Category", aliases: ["category", "topic", "issue_type", "ticket_type", "type", "product_area", "area", "component", "board", "department_name"] },
] as const;

type Field = (typeof fields)[number]["key"];
export type ColumnMapping = Record<Field, number | null>;

export type FeedbackRecord = {
  marketplace?: { feedbackId: string; platform: string; segment: string };
  id: string;
  text: string;
  originalText: string;
  date: string | null;
  source: string | null;
  rating: number | null;
  category: string | null;
  originalRow: number;
};

export type RowIssue = {
  originalRow: number;
  disposition: "Excluded" | "Accepted with warning";
  reasons: string[];
};

export type ImportReport = {
  accepted: FeedbackRecord[];
  issues: RowIssue[];
  counts: {
    total: number;
    rejected: number;
    duplicates: number;
    missingText: number;
    invalidRating: number;
    invalidDate: number;
  };
};

// "Submit Date (UTC)" and "submit-date utc" both become "submit_date_utc".
export function normalizeHeader(header: string) {
  return header.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
}

const emptyMapping = (): ColumnMapping => ({ text: null, title: null, date: null, source: null, rating: null, category: null });

// Survey tools such as Typeform and Google Forms use the question itself as the header.
// When no header names the feedback, pick the column with the longest free text in the first rows.
function longestTextColumn(rows: CsvRow[], skip: Set<number>, width: number) {
  const sample = rows.slice(0, 200);
  let best: { index: number; average: number } | null = null;
  for (let index = 0; index < width; index += 1) {
    if (skip.has(index)) continue;
    const values = sample.map(({ cells }) => (cells[index] ?? "").trim()).filter(Boolean);
    if (values.length < Math.max(1, sample.length / 3)) continue;
    const wordy = values.filter((value) => /\p{L}{2,}.*\s.*\p{L}{2,}/u.test(value)).length;
    if (wordy < values.length / 2) continue;
    const average = values.reduce((sum, value) => sum + value.length, 0) / values.length;
    if (average >= 15 && (!best || average > best.average)) best = { index, average };
  }
  return best?.index ?? null;
}

export function suggestMapping(headers: string[], rows: CsvRow[] = []): ColumnMapping {
  const normalized = headers.map(normalizeHeader);
  const mapping = emptyMapping();
  let textNamed = false;
  for (const { key, aliases } of fields) {
    const matches = normalized.flatMap((header, index) => aliases.some((alias) => alias === header) ? [index] : []);
    if (key === "text" && matches.length) textNamed = true;
    if (matches.length === 1) mapping[key] = matches[0];
  }
  if (!textNamed && rows.length) {
    const taken = new Set(Object.entries(mapping).flatMap(([key, index]) => index === null || key === "title" ? [] : [index]));
    const text = longestTextColumn(rows, taken, headers.length);
    if (text !== null) {
      mapping.text = text;
      if (mapping.title === text) mapping.title = null;
    }
  }
  return mapping;
}

// Header patterns of common tools' raw exports. Recognition only explains the pre-filled mapping.
// The person still checks every column, so a wrong guess costs nothing.
const exportSignatures: { name: string; note?: string; test: (headers: Set<string>) => boolean }[] = [
  { name: "Google Play reviews", test: (h) => h.has("review_submit_date_and_time") || (h.has("package_name") && h.has("star_rating")) },
  { name: "Zendesk tickets", note: "Zendesk's ticket CSV has no ticket description, so the subject is used as the feedback text.", test: (h) => h.has("requester") && h.has("subject") && (h.has("via") || h.has("ticket_type")) },
  { name: "Freshdesk tickets", test: (h) => h.has("ticket_id") && h.has("created_time") },
  { name: "Intercom conversations", test: (h) => h.has("conversation_id") },
  { name: "Typeform responses", test: (h) => h.has("submit_date_utc") },
  { name: "Trustpilot reviews", test: (h) => h.has("review_content") || h.has("review_stars") },
  { name: "Canny posts", test: (h) => h.has("board") && (h.has("votes") || h.has("vote_count")) },
  { name: "Google Forms responses", test: (h) => h.has("timestamp") && h.size >= 2 },
];

export function detectExport(headers: string[]) {
  const set = new Set(headers.map(normalizeHeader));
  const match = exportSignatures.find(({ test }) => test(set));
  return match ? { name: match.name, note: match.note } : null;
}

export function mappingError(mapping: ColumnMapping, columnCount: number): string | null {
  if (mapping.text === null) return "Choose a column for Feedback text.";
  const chosen = Object.values(mapping).filter((index) => index !== null);
  if (chosen.some((index) => !Number.isInteger(index) || index < 0 || index >= columnCount)) {
    return "Choose columns from the detected headers.";
  }
  if (new Set(chosen).size !== chosen.length) return "Use each CSV column for only one field.";
  return null;
}

export type DateOrder = "mdy" | "dmy";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const TIME = String.raw`(?:[ ,T]+\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:\s?[AaPp][Mm])?)?(?:\s?(?:Z|UTC|GMT|[+-]\d{2}:?\d{2}))?`;
const ISO = new RegExp(String.raw`^(\d{4})[-/](\d{2})[-/](\d{2})(?:(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(?:\s?(?:Z|UTC|GMT|[+-]\d{2}:?\d{2}))?)?$`);
const NUMERIC = new RegExp(String.raw`^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})${TIME}$`);
const DAY_FIRST_NAMED = new RegExp(String.raw`^(\d{1,2})[ -]([A-Za-z]{3,9})\.?[ ,-]+(\d{4})${TIME}$`);
const MONTH_FIRST_NAMED = new RegExp(String.raw`^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})${TIME}$`);

function calendarDate(year: number, month: number, day: number) {
  if (!year || !month || !day) return null;
  const value = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value;
}

const monthNumber = (name: string) => {
  const index = MONTHS.indexOf(name.slice(0, 3).toLowerCase());
  return index < 0 ? 0 : index + 1;
};

// Accepts YYYY-MM-DD and ISO timestamps such as 2026-08-03T14:20:00Z, "2026-08-03 14:20:00 +0000" or 2026/08/03,
// named months such as "Aug 3, 2026" or "3 Aug 2026", and, when the column's order is known, 08/03/2026 or 03.08.2026.
// The calendar date as written is kept. Time and time zone are dropped.
export function parseDate(raw: string, order?: DateOrder | null) {
  const value = raw.trim();
  let match = ISO.exec(value);
  if (match) return calendarDate(Number(match[1]), Number(match[2]), Number(match[3]));
  match = DAY_FIRST_NAMED.exec(value);
  if (match) return calendarDate(Number(match[3]), monthNumber(match[2]), Number(match[1]));
  match = MONTH_FIRST_NAMED.exec(value);
  if (match) return calendarDate(Number(match[3]), monthNumber(match[1]), Number(match[2]));
  match = NUMERIC.exec(value);
  if (match && order) {
    const [first, second] = [Number(match[1]), Number(match[2])];
    return order === "mdy" ? calendarDate(Number(match[3]), first, second) : calendarDate(Number(match[3]), second, first);
  }
  return null;
}

// Google Forms and spreadsheet exports write 3/14/2026 or 14/03/2026 depending on locale.
// The order is read from the whole column: a first part above 12 means day first, a second part above 12 means month first.
// If every date could be either, the order stays unknown and those dates are flagged instead of guessed.
export function detectDateOrder(values: string[]): DateOrder | null {
  let dayFirst = false;
  let monthFirst = false;
  for (const value of values) {
    const match = NUMERIC.exec(value.trim());
    if (!match) continue;
    if (Number(match[1]) > 12) dayFirst = true;
    if (Number(match[2]) > 12) monthFirst = true;
  }
  return dayFirst === monthFirst ? null : dayFirst ? "dmy" : "mdy";
}

function parseRating(value: string) {
  if (!/^\d+(?:\.\d+)?$/.test(value)) return null;
  const rating = Number(value);
  return rating >= 1 && rating <= 5 ? rating : null;
}

export function validateRows(csv: ParsedCsv, mapping: ColumnMapping): ImportReport {
  const error = mappingError(mapping, csv.headers.length);
  if (error) throw new Error(error);

  const counts = { total: csv.rows.length, rejected: 0, duplicates: 0, missingText: 0, invalidRating: 0, invalidDate: 0 };
  const accepted: FeedbackRecord[] = [];
  const issues: RowIssue[] = [];
  const seen = new Map<string, number>();
  const dateOrder = mapping.date === null ? null : detectDateOrder(csv.rows.map(({ cells }) => cells[mapping.date ?? -1] ?? ""));

  for (const { cells, originalRow } of csv.rows) {
    const cell = (field: Field) => cells[mapping[field] ?? -1] ?? "";
    // A ticket's subject often carries the point; it is joined to the body so short tickets keep it.
    const title = cell("title").trim();
    const body = cell("text");
    const originalText = title && body.trim() && !body.trim().startsWith(title) ? `${title}\n\n${body}` : body.trim() ? body : title;
    const text = originalText.trim();
    const normalized = text.replace(/\s+/gu, " ").toLowerCase();
    const firstRow = seen.get(normalized);

    let rejection: string | undefined;
    if (cells.length !== csv.headers.length && !(cells.length === 1 && cells[0].trim() === "")) {
      rejection = "The number of fields does not match the header.";
    } else if (!text) {
      counts.missingText += 1;
      rejection = "Feedback text is missing.";
    } else if (originalText.length > MAX_TEXT_LENGTH) {
      rejection = "Feedback exceeds 10,000 characters.";
    } else if (firstRow !== undefined) {
      counts.duplicates += 1;
      rejection = `Duplicate of row ${firstRow} after case and whitespace normalization.`;
    }
    if (rejection) {
      counts.rejected += 1;
      issues.push({ originalRow, disposition: "Excluded", reasons: [rejection] });
      continue;
    }

    const dateValue = cell("date").trim();
    const ratingValue = cell("rating").trim();
    const date = parseDate(dateValue, dateOrder);
    const rating = parseRating(ratingValue);
    const reasons: string[] = [];
    if (dateValue && date === null) {
      counts.invalidDate += 1;
      reasons.push(NUMERIC.test(dateValue) && !dateOrder
        ? "Day and month order is unclear in this column (for example 02/03/2026). Use YYYY-MM-DD."
        : "Date must be a valid calendar date, such as 2026-08-03 or Aug 3, 2026, optionally with a time.");
    }
    if (ratingValue && rating === null) {
      counts.invalidRating += 1;
      reasons.push("Rating must be a number from 1 to 5.");
    }
    if (reasons.length) issues.push({ originalRow, disposition: "Accepted with warning", reasons });

    seen.set(normalized, originalRow);
    accepted.push({
      id: `feedback-row-${originalRow}`, originalRow, text, originalText, date, rating,
      source: cell("source").trim() || null, category: cell("category").trim() || null,
    });
  }

  return { accepted, issues, counts };
}
