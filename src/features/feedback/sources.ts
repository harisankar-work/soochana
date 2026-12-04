// Ways to bring feedback in without saving a file first. Both run in this browser only.
import { MAX_FILE_BYTES } from "./csv";

const sheetHelp = "In Google Sheets, set General access to \"Anyone with the link\" and paste the sheet's address, or use File › Share › Publish to web › CSV. Either way the sheet becomes readable by anyone with the link, so do this only for feedback you may share that way.";

// Rows copied from Google Sheets, Excel, Airtable or a Notion table arrive as tab-separated text.
export function pastedFile(text: string) {
  if (!text.trim()) throw new Error("Paste rows copied from a spreadsheet, including the header row.");
  return new File([text], "pasted-rows.tsv", { type: "text/tab-separated-values" });
}

// Turns a Google Sheets link into its CSV download address.
// "Publish to web" links (…/d/e/…/pub) gain output=csv. Ordinary sheet links (…/d/<id>/edit#gid=…) use the export address,
// which works when the sheet is shared as "Anyone with the link". Other https links are fetched as they are.
export function csvUrl(input: string) {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error("Enter a full link that starts with https://.");
  }
  if (url.protocol !== "https:") throw new Error("Enter a link that starts with https://.");
  if (url.hostname !== "docs.google.com" || !url.pathname.startsWith("/spreadsheets/")) return url.toString();

  const published = /^\/spreadsheets\/d\/e\/[^/]+\/pub(?:html)?$/.exec(url.pathname);
  if (published) {
    url.pathname = url.pathname.replace(/pubhtml$/, "pub");
    url.searchParams.set("output", "csv");
    url.hash = "";
    return url.toString();
  }
  const sheet = /^\/spreadsheets\/d\/([\w-]+)/.exec(url.pathname);
  if (!sheet) throw new Error(`This Google Sheets link isn't recognised. ${sheetHelp}`);
  const gid = /gid=(\d+)/.exec(url.hash)?.[1] ?? url.searchParams.get("gid");
  const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${sheet[1]}/export`);
  exportUrl.searchParams.set("format", "csv");
  if (gid) exportUrl.searchParams.set("gid", gid);
  return exportUrl.toString();
}

export async function fetchLinkedFile(input: string, fetcher: typeof fetch = fetch) {
  const address = csvUrl(input);
  let response: Response;
  try {
    response = await fetcher(address, { credentials: "omit", redirect: "follow" });
  } catch {
    throw new Error(`The link could not be loaded. The site may not allow other pages to read it. ${sheetHelp}`);
  }
  if (!response.ok) throw new Error(`The link returned an error (${response.status}). ${sheetHelp}`);
  if (/text\/html/i.test(response.headers.get("content-type") ?? "")) {
    throw new Error(`The link returned a web page, not CSV. ${sheetHelp}`);
  }
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > MAX_FILE_BYTES) throw new Error("The linked file exceeds 5 MiB. Split it into smaller sheets.");
  const name = new URL(address).hostname === "docs.google.com" ? "google-sheet.csv" : decodeURIComponent(new URL(address).pathname.split("/").pop() || "linked.csv");
  return new File([bytes], /\.(csv|tsv|txt)$/i.test(name) ? name : `${name}.csv`, { type: "text/csv" });
}
