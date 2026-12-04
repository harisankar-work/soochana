import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import type { IssueTrend } from "./trends";

export function TrendBadge({ trend }: { trend: IssueTrend }) {
  const Icon = trend.status === "rising" ? TrendingUp : trend.status === "falling" ? TrendingDown : Minus;
  return <span className={`trend-badge trend-${trend.status}`} title={trend.summary}>
    <Icon aria-hidden="true" size={14} />{trend.label}
  </span>;
}

// The badge, the plain-language sentence, and a small bar per period so the shape is visible at a glance.
export function TrendDetail({ trend }: { trend: IssueTrend }) {
  const history = trend.history ?? [];
  const peak = Math.max(1, ...history.map(({ count }) => count));
  return <div className="trend-detail">
    <p><TrendBadge trend={trend} /> <span>{trend.summary}</span></p>
    {history.length > 1 && trend.unit && <div className="trend-history-row"><ol className="trend-history" aria-label={`Reviews per ${trend.unit.name}, oldest first`}>
      {history.map(({ start, end, count, total }) => <li key={start} title={`${start} to ${end}: ${count} of ${total} reviews`}>
        <span className="trend-history-bar" style={{ height: `${Math.max(count ? 8 : 2, (count / peak) * 100)}%` }} />
        <span className="sr-only">{start} to {end}: {count} of {total} reviews</span>
      </li>)}
    </ol><span className="import-note" aria-hidden="true">Last {history.length} {trend.unit.plural}</span></div>}
    {trend.undated > 0 && trend.history && <p className="import-note">{trend.undated} undated {trend.undated === 1 ? "review is" : "reviews are"} not counted in the trend.</p>}
  </div>;
}
