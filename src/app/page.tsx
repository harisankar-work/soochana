import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { PreparedDemoButton } from "@/features/demo/demo-controls";
import { DashboardData } from "@/features/analytics/dashboard";
import { PageHeader } from "@/components/layout/app-shell";
import { SignalSorter } from "@/components/home/signal-sorter";

const workflow = [
  { label: "Upload Feedback", detail: <>A CSV, pasted spreadsheet rows or a shared Google Sheets link. One column of feedback text is enough. <a href="/demo/soochana-demo.csv" download>Download a sample CSV</a> to see the format.</> },
  { label: "Analyse Sentiment", detail: "A model in this tab marks each review negative, neutral or positive. Star ratings take priority when you have them." },
  { label: "Discover Issues", detail: "Similar reviews are grouped into recurring problems. You rename, merge and confirm them." },
  { label: "Prioritize Actions", detail: "Score each issue on frequency, severity and impact, then export tickets for Jira, Linear or Slack." },
];

export default function Dashboard() {
  return (
    <>
      <PageHeader title="Dashboard" description="An overview of your customer feedback and product issues." />
      <DashboardData empty={<>
      <section className="hero" aria-labelledby="dashboard-intro">
        <div className="hero-content">
          <h2 id="dashboard-intro">Turn customer feedback into clear product decisions.</h2>
          <p>Upload a CSV of reviews or support tickets. Soochana finds the recurring problems, ranks them, and turns them into tickets for Jira or your project tool. Everything runs in this browser.</p>
          <div className="hero-actions">
            <Link href="/feedback" className="primary-link">Upload Feedback <ArrowUpRight aria-hidden="true" size={16} /></Link>
            <PreparedDemoButton label="See a finished example" className="hero-upload" />
          </div>
        </div>
        <SignalSorter />
      </section>

      <section className="workflow" aria-labelledby="workflow">
        <h2 id="workflow">Feedback workflow</h2>
        <p>Import feedback, analyse sentiment, discover themes, and prioritize investigations.</p>
        <ol className="workflow-list">
          {workflow.map(({ label, detail }) => (
            <li key={label}>
              <h3>{label}</h3>
              <p>{detail}</p>
            </li>
          ))}
        </ol>
      </section>
      </>} />
    </>
  );
}
