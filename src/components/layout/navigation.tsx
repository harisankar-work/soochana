"use client";

import { AudioLines, Compass, LayoutDashboard, MessagesSquare, Target } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./theme-toggle";

/* Only one label is displayed at a time (CSS), so the link's accessible name always matches the text people see. */
const destinations = [
  { href: "/", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { href: "/feedback", label: "Feedback Analysis", short: "Feedback", icon: MessagesSquare },
  { href: "/issues", label: "Issue Explorer", short: "Issues", icon: Compass },
  { href: "/prioritization", label: "Prioritization", short: "Priorities", icon: Target },
];

export function Navigation() {
  const pathname = usePathname();

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <Link href="/" className="brand">
          <span className="brand-mark"><AudioLines aria-hidden="true" size={21} /></span>
          Soochana
        </Link>
        <ThemeToggle />
      </div>
      <nav aria-label="Main navigation">
        <ul className="nav-list">
          {destinations.map(({ href, label, short, icon: Icon }) => (
            <li key={href}>
              <Link href={href} aria-current={pathname === href ? "page" : undefined} className="nav-link">
                <Icon aria-hidden="true" size={18} />
                <span className="nav-label">{label}</span>
                <span className="nav-label-short">{short}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
