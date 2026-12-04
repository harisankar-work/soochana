"use client";

import Link from "next/link";
import { PreparedDemoButton } from "../demo/demo-controls";
import { fetchMarketplaceFile, marketplaceSize, withMarketplaceMetadata } from "../demo/marketplace";
import { LIMIT } from "../issues/protocol";
import { Check, FileUp } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { SentimentPanel } from "../sentiment/sentiment-panel";
import { readCsv, type ParsedCsv } from "./csv";
import { FeedbackPreview, QualityReport } from "./preview";
import { useFeedbackSession } from "./session";
import { fetchLinkedFile, pastedFile } from "./sources";
import { detectExport, fields, mappingError, suggestMapping, validateRows, type ColumnMapping, type ImportReport } from "./validation";
import { plural } from "@/lib/plural";

const steps = ["Upload", "Map Columns", "Review Quality", "Preview", "Confirm"] as const;
type Step = (typeof steps)[number];
type Draft = { file: { name: string; size: number }; csv: ParsedCsv; mapping: ColumnMapping; marketplace?: true };
type FileInfo = Draft["file"];

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function UploadArea({ busy, onFile }: { busy: boolean; onFile: (files: FileList) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="csv-drop" onDragOver={(event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = busy ? "none" : "copy";
    }} onDrop={(event) => {
      event.preventDefault();
      if (!busy && event.dataTransfer.files.length) onFile(event.dataTransfer.files);
    }}>
      <span className="icon-tile"><FileUp aria-hidden="true" size={20} /></span>
      <p>Drop a CSV here or browse for a file.</p>
      <p id="csv-limits" className="import-note">CSV or tab-separated text · up to 5 MiB, 10,000 data rows and 200 columns</p>
      <input ref={input} hidden type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" aria-label="CSV file" onChange={(event) => {
        if (event.target.files?.length) onFile(event.target.files);
        event.target.value = "";
      }} />
      <div className="import-actions justify-center">
        <button type="button" className="import-button import-primary" aria-describedby="csv-limits" disabled={busy} onClick={() => input.current?.click()}>Browse CSV</button>
        <a className="import-button" href="/demo/soochana-demo.csv" download>Download sample CSV</a>
      </div>
    </div>
  );
}

// For teams whose feedback already lives in a spreadsheet or a support tool's export.
function OtherSources({ busy, onPaste, onLink }: { busy: boolean; onPaste: (text: string) => void; onLink: (link: string) => void }) {
  const [pasted, setPasted] = useState("");
  const [link, setLink] = useState("");
  return (
    <div className="import-sources">
      <form onSubmit={(event) => { event.preventDefault(); onPaste(pasted); }}>
        <label>Or paste rows from a spreadsheet
          <textarea rows={4} value={pasted} onChange={(event) => setPasted(event.target.value)} aria-describedby="paste-help"
            placeholder={"Feedback\tDate\tRating\nCheckout keeps failing\t2026-11-20\t2"} />
        </label>
        <p id="paste-help" className="import-note">Select the rows in Google Sheets, Excel, Airtable or a Notion table, including the header row, then copy and paste here.</p>
        <button type="submit" className="import-button" disabled={busy || !pasted.trim()}>Use pasted rows</button>
      </form>
      <form onSubmit={(event) => { event.preventDefault(); onLink(link); }}>
        <label>Or load a Google Sheets link
          <input type="url" inputMode="url" value={link} onChange={(event) => setLink(event.target.value)} aria-describedby="link-help"
            placeholder="https://docs.google.com/spreadsheets/d/…" />
        </label>
        <p id="link-help" className="import-note">Share the sheet as “Anyone with the link” and paste its address, or paste any https link to a CSV file. This browser fetches it directly. Soochana has no server that sees it.</p>
        <button type="submit" className="import-button" disabled={busy || !link.trim()}>Load from link</button>
      </form>
    </div>
  );
}

function ExportHint({ headers }: { headers: string[] }) {
  const found = detectExport(headers);
  if (!found) return null;
  return <p className="import-note" role="status">This looks like a {found.name} export, so the columns below are pre-filled. Check them before continuing.{found.note ? ` ${found.note}` : ""}</p>;
}

export function ImportWorkflow() {
  const { dataset, setDataset, autoDiscovery, setAutoDiscovery, issues, sentiment } = useFeedbackSession();
  const [step, setStep] = useState<Step>("Upload");
  const [mode, setMode] = useState<"Import" | "Summary" | "View" | "Remove">(() => dataset ? "Summary" : "Import");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<FileInfo | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const pendingRead = useRef(false);
  const stageTitle = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef(false);

  useEffect(() => {
    if (focusNext.current) {
      stageTitle.current?.focus();
      focusNext.current = false;
    }
  }, [step, mode]);

  function goTo(next: Step) {
    focusNext.current = true;
    setStep(next);
    setError("");
  }

  function show(next: typeof mode) {
    focusNext.current = true;
    setMode(next);
    setNotice("");
  }

  function resetDraft() {
    setDraft(null);
    setSelected(null);
    setReport(null);
    goTo("Upload");
  }

  async function loadFile(getFile: () => File | Promise<File>, marketplace?: true) {
    if (pendingRead.current) return;
    setError("");
    setNotice("");
    setSelected(null);
    pendingRead.current = true;
    setBusy(true);
    try {
      const file = await getFile();
      const info = { name: file.name, size: file.size };
      setSelected(info);
      const csv = await readCsv(file);
      setDraft({ file: info, csv, mapping: suggestMapping(csv.headers, csv.rows), marketplace });
      goTo("Map Columns");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to read the CSV. Choose another file.");
    } finally {
      pendingRead.current = false;
      setBusy(false);
    }
  }

  function selectFile(files: FileList) {
    if (pendingRead.current) return;
    if (files.length !== 1) {
      setNotice("");
      setError("Choose one CSV file at a time.");
      return;
    }
    const file = files[0];
    void loadFile(() => file);
  }

  function selectDemo() {
    void loadFile(fetchMarketplaceFile, true);
  }

  const openDemo = useEffectEvent(() => {
    if (!dataset && window.location.hash === "#demo") selectDemo();
  });
  useEffect(() => { const timer = setTimeout(() => openDemo(), 0); return () => clearTimeout(timer); }, []);

  function reviewMapping() {
    if (!draft) return;
    const problem = mappingError(draft.mapping, draft.csv.headers.length);
    if (problem) {
      setError(problem);
      return;
    }
    setReport(validateRows(draft.csv, draft.mapping));
    goTo("Review Quality");
  }

  function confirmImport() {
    if (!draft || !report?.accepted.length) return;
    const mapping = suggestMapping(draft.csv.headers, draft.csv.rows);
    const marketplace = draft.marketplace && report.accepted.length === marketplaceSize &&
      fields.every(({ key }) => draft.mapping[key] === mapping[key]) ? true : undefined;
    try {
      const records = marketplace ? withMarketplaceMetadata(draft.csv, report.accepted) : report.accepted;
      setDataset({ ...draft.file, records, marketplace }, true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The demo data could not be loaded.");
      return;
    }
    resetDraft();
    show("Summary");
    setNotice(dataset ? "Replacement dataset imported." : "Feedback imported.");
  }

  return (
    <div className="feedback-import">
      <p className="import-privacy">Files, pasted rows and linked sheets are processed in this browser, with no upload to a server. Refreshing or closing the page clears the imported dataset.</p>
      <p className="import-note" role="status">{notice}</p>
      {mode !== "Import" && dataset ? (
        <section className="panel import-panel" aria-labelledby="import-stage">
          <h2 id="import-stage" tabIndex={-1} ref={stageTitle}>{mode === "Remove" ? "Remove imported dataset?" : mode === "View" ? "Imported feedback" : "Imported dataset"}</h2>
          <p className="file-info"><strong>{dataset.name}</strong> · {fileSize(dataset.size)} · {plural(dataset.records.length, "record")}</p>
          {mode !== "Remove" && <div>
            <p role="status">{sentiment.busy && dataset.marketplace ? "Running demo sentiment before issue discovery…" : issues.busy ? issues.analysis.phase === "download" ? "Downloading discovery model…" : "Discovering issues…" :
              issues.analysis.phase === "error" ? "Issue discovery failed. You can retry or organize feedback manually." :
              issues.analysis.phase === "cancelled" ? "Issue discovery cancelled." :
              issues.grouping?.phase === "error" ? "Grouping could not finish. Retry discovery with fewer records." :
              issues.grouping ? "Grouping similar reviews…" :
              issues.analysis.phase === "complete" ? "Issue discovery finished." : "Issue discovery has not run."}</p>
            {issues.busy && <progress aria-label="Issue discovery progress" max={issues.analysis.phase === "download" ? 100 : issues.analysis.selected}
              value={issues.analysis.phase === "download" ? issues.analysis.progress : issues.analysis.phase === "embed" ? issues.analysis.embeddings.length + issues.analysis.failed : undefined} />}
            <div className="import-actions">
              <Link href="/issues" className="import-button">Review issues and unassigned feedback</Link>
              {issues.busy ? <button className="import-button" onClick={issues.cancel}>Cancel discovery</button> :
                ["error", "cancelled"].includes(issues.analysis.phase) && <button className="import-button" disabled={sentiment.busy}
                  onClick={() => issues.start(dataset.records, Math.min(LIMIT, dataset.records.length))}>Retry discovery</button>}
            </div>
          </div>}
          {mode === "Remove" ? (
            <>
              <p>This removes the dataset, its model results, and its prioritization issues and drafts from this browser session.</p>
              <div className="import-actions">
                <button className="import-button" onClick={() => show("Summary")}>Keep dataset</button>
                <button className="import-button import-danger" onClick={() => {
                  setDataset(null);
                  show("Import");
                  setNotice("Dataset removed.");
                }}>Confirm removal</button>
              </div>
            </>
          ) : (
            <>
              {mode === "View" && <FeedbackPreview records={dataset.records} />}
              <div className="import-actions">
                <button className="import-button import-primary" onClick={() => show(mode === "View" ? "Summary" : "View")}>{mode === "View" ? "Back to summary" : "View imported feedback"}</button>
                <button className="import-button" onClick={() => show("Import")}>Replace dataset</button>
                <button className="import-button" onClick={() => show("Remove")}>Remove dataset</button>
              </div>
            </>
          )}
        </section>
      ) : (
        <>
          <ol className="import-steps" aria-label="Import steps">
            {steps.map((label, index) => <li key={label} aria-current={step === label ? "step" : undefined}>
              <span aria-hidden="true">{steps.indexOf(step) > index ? <Check size={15} /> : index + 1}</span>{label}
            </li>)}
          </ol>
          <section id="start-import" className="panel import-panel" aria-labelledby="import-stage">
            <h2 id="import-stage" ref={stageTitle} tabIndex={-1}>{step === "Upload" ? "Upload feedback" : step}</h2>
            {selected && <p className="file-info"><strong>{selected.name}</strong> · {fileSize(selected.size)}</p>}
            {error && <p className="import-error" role="alert">{error}</p>}
            {step === "Upload" && (
              <>
                <UploadArea busy={busy} onFile={selectFile} />
                <OtherSources busy={busy} onPaste={(text) => void loadFile(() => pastedFile(text))} onLink={(link) => void loadFile(() => fetchLinkedFile(link))} />
                <div className="import-actions">
                  <button type="button" className="import-button" disabled={busy} aria-describedby="demo-description" onClick={selectDemo}>Try Demo Dataset</button>
                  {!dataset && <PreparedDemoButton />}
                </div>
                <p id="demo-description" className="import-note">Review and import {marketplaceSize} synthetic reviews from a fictional marketplace for live analysis.</p>
                {busy && <p role="status">Reading CSV…</p>}
              </>
            )}
            {step === "Map Columns" && draft && (
              <form onSubmit={(event) => { event.preventDefault(); reviewMapping(); }}>
                <ExportHint headers={draft.csv.headers} />
                <p>Match the detected headers to feedback fields. Only feedback text is required. A title or subject is joined to the feedback text.</p>
                <div className="mapping-fields">
                  {fields.map(({ key, label }) => (
                    <label key={key}>{label} <span className="import-note">({key === "text" ? "required" : "optional"})</span>
                      <select value={draft.mapping[key] ?? ""} onChange={(event) => {
                        const value = event.target.value;
                        setDraft({ ...draft, mapping: { ...draft.mapping, [key]: value === "" ? null : Number(value) } });
                        setError("");
                      }}>
                        <option value="">Choose a column</option>
                        {draft.csv.headers.map((header, index) => (
                          <option key={index} value={index}>{header || "Unnamed column"} (column {index + 1})</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                <div className="import-actions">
                  <button type="button" className="import-button" onClick={resetDraft}>Choose another file</button>
                  <button type="submit" className="import-button import-primary">Review quality</button>
                </div>
              </form>
            )}
            {step === "Review Quality" && report && (
              <>
                <QualityReport report={report} />
                <div className="import-actions">
                  <button className="import-button" onClick={() => goTo("Map Columns")}>Edit column mapping</button>
                  <button className="import-button import-primary" onClick={() => goTo("Preview")}>Preview accepted records</button>
                </div>
              </>
            )}
            {step === "Preview" && report && (
              <>
                <FeedbackPreview records={report.accepted} />
                <div className="import-actions">
                  <button className="import-button" onClick={() => goTo("Map Columns")}>Edit column mapping</button>
                  <button className="import-button" onClick={() => goTo("Review Quality")}>Back to quality review</button>
                  <button className="import-button import-primary" disabled={!report.accepted.length} onClick={() => goTo("Confirm")}>Continue to confirmation</button>
                </div>
              </>
            )}
            {step === "Confirm" && report && (
              <>
                <p>{report.accepted.length} accepted · {report.counts.rejected} excluded</p>
                <label className="priority-checkbox"><input type="checkbox" checked={autoDiscovery} onChange={(event) => setAutoDiscovery(event.target.checked)} /> Automatically discover issues after import</label>
                {draft?.marketplace && <p className="import-note">The live demo runs sentiment first, then issue discovery.</p>}
                {dataset && <p>This replaces <strong className="file-info">{dataset.name}</strong> and clears its records, model results, and prioritization issues and drafts from this session.</p>}
                <div className="import-actions">
                  <button className="import-button" onClick={() => goTo("Preview")}>Back to preview</button>
                  <button className="import-button import-primary" onClick={confirmImport}>{dataset ? "Replace dataset and import" : "Import"} {report.accepted.length} feedback {report.accepted.length === 1 ? "record" : "records"}</button>
                </div>
              </>
            )}
            {dataset && <div className="import-actions"><button className="import-button" disabled={busy} onClick={() => { resetDraft(); show("Summary"); }}>Cancel replacement</button></div>}
          </section>
        </>
      )}
      {dataset && mode !== "Import" && mode !== "Remove" && <SentimentPanel />}
    </div>
  );
}
