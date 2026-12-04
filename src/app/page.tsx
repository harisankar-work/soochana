import { ArrowRight, ArrowUpRight, Compass, Inbox, MessageCircle, MessagesSquare, Target, Upload } from "lucide-react";
import Link from "next/link";
import { PreparedDemoButton } from "@/features/demo/demo-controls";
import { DashboardData } from "@/features/analytics/dashboard";
import { PageHeader } from "@/components/layout/app-shell";
import { EmptyState } from "@/components/ui/empty-state";

const metrics = [
  { label: "Total Feedback", icon: MessagesSquare },
  { label: "Sentiment Breakdown", icon: MessageCircle },
  { label: "Identified Issues", icon: Compass },
  { label: "Priority Issues", icon: Target },
];

const workflow = [
  { label: "Upload Feedback", icon: Upload },
  { label: "Analyse Sentiment", icon: MessageCircle },
  { label: "Discover Issues", icon: Compass },
  { label: "Prioritize Actions", icon: Target },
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
          <p className="import-note">Your CSV needs one column of feedback text. Rating, date, source and category columns are optional and add charts and trends. Columns named review, feedback, comment, rating, date or created are matched automatically. <a className="underline" href="/demo/soochana-demo.csv" download>Download a sample CSV</a> to see the format.</p>
        </div>
        <div className="hero-art" aria-hidden="true" />
      </section>

      <section className="section" aria-labelledby="overview">
        <h2 id="overview">Feedback overview</h2>
        <ul className="metric-grid">
          {metrics.map(({ label, icon: Icon }) => (
            <li className="panel metric" key={label}>
              <span className="icon-tile"><Icon aria-hidden="true" size={18} /></span>
              <h3>{label}</h3>
              <p>No data yet</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="section panel workflow" aria-labelledby="workflow">
        <h2 id="workflow">Feedback workflow</h2>
        <p>Import feedback, analyse sentiment, discover themes, and prioritize investigations.</p>
        <ol className="workflow-list">
          {workflow.map(({ label, icon: Icon }, index) => (
            <li key={label}>
              <Icon aria-hidden="true" size={18} />
              <span>{label}</span>
              {index < workflow.length - 1 && <ArrowRight className="step-arrow" aria-hidden="true" size={15} />}
            </li>
          ))}
        </ol>
      </section>

      <div className="section">
        <EmptyState icon={Inbox} title="No feedback to analyse yet">
          <p>Import a CSV of reviews or support tickets to preview your feedback.</p>
        </EmptyState>
      </div>
      </>} />
    </>
  );
}
