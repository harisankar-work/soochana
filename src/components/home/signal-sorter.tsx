import type { CSSProperties } from "react";

// Real rows from public/demo/soochana-demo.csv and the issues the prepared demo finds in them.
const quotes = [
  { text: "The payment page timed out after I clicked Pay and charged my card twice.", tone: "Negative", issue: 0 },
  { text: "I can't plan around the delivery slot because it keeps getting pushed to tomorrow.", tone: "Negative", issue: 1 },
  { text: "I never receive the sign-in verification code, even after requesting another.", tone: "Negative", issue: 2 },
  { text: "Card payment worked in the browser after failing in the app.", tone: "Neutral", issue: 0 },
  { text: "The courier apologized for the delivery delay, and the parcel turned up the next morning.", tone: "Neutral", issue: 1 },
  { text: "The log-in screen keeps rejecting my verification code and locks me out of my account.", tone: "Negative", issue: 2 },
  { text: "Three failed payment attempts left three pending charges and no order.", tone: "Negative", issue: 0 },
] as const;

const issues = [
  { title: "Card payments fail during checkout", count: 18 },
  { title: "Deliveries miss their promised date", count: 18 },
  { title: "Account verification blocks sign-in", count: 10 },
];

const y = (index: number, total: number) => ((index + 0.5) / total) * 100;

export function SignalSorter() {
  return (
    <figure className="sorter" aria-labelledby="sorter-caption">
      <ul className="sorter-quotes">
        {quotes.map(({ text, tone }, index) => (
          <li key={text} data-tone={tone} style={{ "--i": index } as CSSProperties}>
            <span className="sr-only">{tone}: </span>{text}
          </li>
        ))}
      </ul>
      <svg className="sorter-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {quotes.map(({ text, issue }, index) => {
          const from = y(index, quotes.length);
          const to = y(issue, issues.length);
          return <path key={text} style={{ "--i": index } as CSSProperties} data-issue={issue}
            d={`M0 ${from} C 55 ${from}, 45 ${to}, 100 ${to}`} />;
        })}
      </svg>
      <ol className="sorter-issues">
        {issues.map(({ title, count }, index) => (
          <li key={title} style={{ "--i": index } as CSSProperties}>
            <strong>{count}</strong>
            <span>{title}</span>
          </li>
        ))}
      </ol>
      <figcaption id="sorter-caption">From the sample dataset: 100 reviews grouped into issues, ranked by how many people report them.</figcaption>
    </figure>
  );
}
