import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { PreparedDemoButton } from "@/features/demo/demo-controls";
import { DashboardData } from "@/features/analytics/dashboard";
import { PageHeader } from "@/components/layout/app-shell";
import { SignalSorter } from "@/components/home/signal-sorter";

const workflow = [
  { label: "Upload Feedback", detail: <>A CSV, pasted rows or a Google Sheets link. <a href="/demo/soochana-demo.csv" download>Sample CSV</a></> },
  { label: "Analyse Sentiment", detail: "Each review is marked negative, neutral or positive." },
  { label: "Discover Issues", detail: "Similar reviews are grouped into recurring problems." },
  { label: "Prioritize Actions", detail: "Rank the issues and export them as tickets." },
];

export default function Dashboard() {
  return (
    <>
      <DashboardData header={<PageHeader title="Dashboard" description="An overview of your customer feedback and product issues." />} empty={<>
      <section className="hero" aria-labelledby="dashboard-intro">
        <div className="hero-content">
          <h1 id="dashboard-intro">Turn customer feedback into clear product decisions.</h1>
          <p>Find the recurring problems in your reviews and tickets. Everything runs in your browser.</p>
          <div className="hero-actions">
            <Link href="/feedback" className="primary-link">Upload Feedback <ArrowUpRight aria-hidden="true" size={16} /></Link>
            <PreparedDemoButton label="See a finished example" className="hero-upload" />
          </div>
        </div>
        <SignalSorter />
      </section>

      <section className="workflow" aria-labelledby="workflow">
        <h2 id="workflow">Feedback workflow</h2>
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
