import { describe, expect, it, vi } from "vitest";
import { decodeText, parseCsv, readCsv } from "@/features/feedback/csv";
import { csvUrl, fetchLinkedFile, pastedFile } from "@/features/feedback/sources";
import { detectDateOrder, detectExport, parseDate, suggestMapping, validateRows } from "@/features/feedback/validation";

// Header rows written from each tool's documented or commonly reported export columns.
// They are not real customer exports, which could not be obtained for this test.
const exports = {
  googlePlay: "Package Name,App Version Code,App Version Name,Reviewer Language,Device,Review Submit Date and Time,Review Submit Millis Since Epoch,Review Last Update Date and Time,Review Last Update Millis Since Epoch,Star Rating,Review Title,Review Text,Developer Reply Date and Time,Developer Reply Millis Since Epoch,Developer Reply Text,Review Link\n" +
    "com.example,12,1.2,en,pixel,2026-11-20T08:15:00Z,1,2026-11-20T08:15:00Z,1,2,Crashes,App crashes when I open the camera,,,,https://play.google.com/x",
  zendesk: "Id,Requester,Requester id,Assignee,Group,Subject,Tags,Status,Priority,Via,Ticket type,Created at,Updated at\n" +
    "101,Ana,9,Sam,Support,Refund never arrived after cancelling,refund,open,high,Email,problem,2026-11-20 10:20:30 +0000,2026-11-21 09:00:00 +0000",
  freshdesk: "Ticket ID,Subject,Description,Status,Priority,Source,Type,Agent,Created time\n" +
    "7,Login loop,The login page keeps sending me back to the start,Open,High,Portal,Problem,Ravi,2026-11-20 10:20:30",
  typeform: "#,What could we do better?,How likely are you to recommend us?,Start Date (UTC),Submit Date (UTC),Network ID\n" +
    "a1,The export button is hard to find and the PDF is blurry,7,2026-11-20 10:00:00,2026-11-20 10:02:11,n1\n" +
    "a2,Please add dark mode for night shifts,9,2026-11-21 10:00:00,2026-11-21 10:02:11,n2",
  googleForms: "Timestamp,Your email,Anything else you want to tell us?\n" +
    "11/20/2026 14:03:22,a@example.com,Search results load far too slowly on my phone\n" +
    "11/21/2026 9:01:05,b@example.com,Love the new dashboard layout and colours",
};

describe("exports from common tools", () => {
  it("maps a Google Play reviews report, including its UTF-16 encoding", async () => {
    const bytes = new Uint8Array([0xff, 0xfe, ...new Uint8Array(new Uint16Array([...exports.googlePlay].map((c) => c.charCodeAt(0))).buffer)]);
    const csv = await readCsv(new File([bytes], "reviews_com.example_202611.csv"));
    const mapping = suggestMapping(csv.headers, csv.rows);
    expect(detectExport(csv.headers)?.name).toBe("Google Play reviews");
    expect(mapping).toMatchObject({ text: 11, title: 10, date: 5, rating: 9 });
    expect(validateRows(csv, mapping).accepted[0]).toMatchObject({ text: "Crashes\n\nApp crashes when I open the camera", date: "2026-11-20", rating: 2 });
  });

  it("uses the subject of a Zendesk ticket export, which has no description", () => {
    const csv = parseCsv(exports.zendesk);
    const mapping = suggestMapping(csv.headers, csv.rows);
    expect(detectExport(csv.headers)?.name).toBe("Zendesk tickets");
    expect(mapping).toMatchObject({ text: 5, title: null, date: 11, source: 9, category: 10 });
    expect(validateRows(csv, mapping).accepted[0]).toMatchObject({ text: "Refund never arrived after cancelling", date: "2026-11-20", source: "Email" });
  });

  it("joins a Freshdesk subject and description", () => {
    const csv = parseCsv(exports.freshdesk);
    const mapping = suggestMapping(csv.headers, csv.rows);
    expect(detectExport(csv.headers)?.name).toBe("Freshdesk tickets");
    expect(validateRows(csv, mapping).accepted[0]).toMatchObject({ text: "Login loop\n\nThe login page keeps sending me back to the start", date: "2026-11-20", source: "Portal", category: "Problem" });
  });

  it("finds the open-ended question in Typeform and Google Forms responses", () => {
    for (const [content, name, text, date] of [[exports.typeform, "Typeform responses", 1, 4], [exports.googleForms, "Google Forms responses", 2, 0]] as const) {
      const csv = parseCsv(content);
      const mapping = suggestMapping(csv.headers, csv.rows);
      expect(detectExport(csv.headers)?.name).toBe(name);
      expect(mapping).toMatchObject({ text, date });
      expect(validateRows(csv, mapping).accepted.map(({ date }) => date)).toEqual(["2026-11-20", "2026-11-21"]);
    }
  });

  it("does not guess a text column when no column holds sentences", () => {
    const csv = parseCsv("id,count\n1,2\n3,4");
    expect(suggestMapping(csv.headers, csv.rows).text).toBeNull();
    expect(detectExport(csv.headers)).toBeNull();
  });
});

describe("dates written by spreadsheets and support tools", () => {
  it("reads ISO variants and named months", () => {
    expect(["2026-08-03 14:20:00 +0000", "2026/08/03", "2026-08-03 14:20:00 UTC", "Aug 3, 2026", "3 Aug 2026", "August 3 2026 10:00 AM"].map((value) => parseDate(value)))
      .toEqual(Array(6).fill("2026-08-03"));
  });

  it("reads day and month order from the whole column", () => {
    expect(detectDateOrder(["3/14/2026", "4/2/2026"])).toBe("mdy");
    expect(detectDateOrder(["14/03/2026", "02.04.2026"])).toBe("dmy");
    expect(detectDateOrder(["02/03/2026"])).toBeNull();
    expect(detectDateOrder(["14/03/2026", "03/14/2026"])).toBeNull();
    expect(parseDate("4/2/2026 9:01:05 PM", "mdy")).toBe("2026-04-02");
    expect(parseDate("4/2/2026", "dmy")).toBe("2026-02-04");
    expect(parseDate("4/2/2026")).toBeNull();
  });

  it("flags dates whose order cannot be told rather than guessing", () => {
    const report = validateRows(parseCsv("review,date\nA,02/03/2026\nB,04/05/2026"), { text: 0, title: null, date: 1, source: null, rating: null, category: null });
    expect(report.accepted.map(({ date }) => date)).toEqual([null, null]);
    expect(report.issues[0].reasons[0]).toMatch(/order is unclear/);
  });
});

describe("other ways in", () => {
  it("accepts rows pasted from a spreadsheet", async () => {
    const csv = await readCsv(pastedFile("Feedback\tRating\nCheckout keeps failing\t2\nGreat support\t5\n"));
    expect(csv.headers).toEqual(["Feedback", "Rating"]);
    expect(validateRows(csv, suggestMapping(csv.headers, csv.rows)).accepted).toHaveLength(2);
    expect(() => pastedFile("  ")).toThrow(/Paste rows/);
  });

  it("decodes UTF-16 big-endian and still rejects broken UTF-8", () => {
    expect(decodeText(Uint8Array.of(0xfe, 0xff, 0, 0x61))).toBe("a");
    expect(() => decodeText(Uint8Array.of(0xc3, 0x28))).toThrow(/UTF-8/);
  });

  it("turns Google Sheets links into CSV addresses", () => {
    expect(csvUrl("https://docs.google.com/spreadsheets/d/e/2PACX-abc/pubhtml")).toBe("https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?output=csv");
    expect(csvUrl("https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?gid=0&single=true&output=csv")).toBe("https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?gid=0&single=true&output=csv");
    expect(csvUrl("https://docs.google.com/spreadsheets/d/1AbC_d-9/edit#gid=42")).toBe("https://docs.google.com/spreadsheets/d/1AbC_d-9/export?format=csv&gid=42");
    expect(csvUrl("https://example.com/data/feedback.csv")).toBe("https://example.com/data/feedback.csv");
    expect(() => csvUrl("http://example.com/a.csv")).toThrow(/https/);
    expect(() => csvUrl("not a link")).toThrow(/https/);
  });

  it("loads a linked CSV and explains a web page or a blocked fetch", async () => {
    const ok = vi.fn(async () => new Response("review\nSlow app", { headers: { "content-type": "text/csv" } }));
    const file = await fetchLinkedFile("https://docs.google.com/spreadsheets/d/e/x/pub?output=csv", ok as unknown as typeof fetch);
    expect(file.name).toBe("google-sheet.csv");
    expect((await readCsv(file)).rows[0].cells).toEqual(["Slow app"]);
    expect(ok).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ credentials: "omit" }));

    const page = vi.fn(async () => new Response("<html>", { headers: { "content-type": "text/html; charset=utf-8" } }));
    await expect(fetchLinkedFile("https://example.com/a.csv", page as unknown as typeof fetch)).rejects.toThrow(/web page, not CSV/);
    const blocked = vi.fn(async () => { throw new TypeError("Failed to fetch"); });
    await expect(fetchLinkedFile("https://example.com/a.csv", blocked as unknown as typeof fetch)).rejects.toThrow(/could not be loaded/);
  });
});
