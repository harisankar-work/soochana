import { render, screen, within } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { describe, expect, it, vi } from "vitest";
import Dashboard from "@/app/page";
import FeedbackPage from "@/app/feedback/page";
import IssuesPage from "@/app/issues/page";
import PrioritizationPage from "@/app/prioritization/page";
import { FeedbackSession } from "@/features/feedback/session";
import { AppShell } from "@/components/layout/app-shell";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/") }));

describe("application shell", () => {
  it("exposes the main landmark, skip link and each primary route", () => {
    render(<AppShell><p>Page content</p></AppShell>);
    expect(screen.getByRole("main")).toHaveTextContent("Page content");
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main-content");
    const nav = within(screen.getByRole("navigation", { name: "Main navigation" }));
    expect(nav.getByRole("link", { name: /^Dashboard/ })).toHaveAttribute("href", "/");
    expect(nav.getByRole("link", { name: /^Feedback Analysis/ })).toHaveAttribute("href", "/feedback");
    expect(nav.getByRole("link", { name: /^Issue Explorer/ })).toHaveAttribute("href", "/issues");
    expect(nav.getByRole("link", { name: /^Prioritization/ })).toHaveAttribute("href", "/prioritization");
  });

  it("names each link after its visible label, so phone tabs pass label-in-name", () => {
    render(<AppShell><p>Page content</p></AppShell>);
    const nav = within(screen.getByRole("navigation", { name: "Main navigation" }));
    for (const [full, short] of [["Dashboard", "Home"], ["Feedback Analysis", "Feedback"], ["Issue Explorer", "Issues"], ["Prioritization", "Priorities"]]) {
      const link = nav.getByRole("link", { name: new RegExp(`^${full}`) });
      expect(link).not.toHaveAttribute("aria-label");
      expect(link.querySelector(".nav-label")).toHaveTextContent(full);
      expect(link.querySelector(".nav-label-short")).toHaveTextContent(short);
      expect(link.querySelector(".nav-label-short")).not.toHaveAttribute("aria-hidden");
    }
  });

  it("marks the current route for assistive technology", () => {
    vi.mocked(usePathname).mockReturnValueOnce("/issues");
    render(<AppShell>Page content</AppShell>);
    expect(screen.getByRole("link", { name: /^Issue Explorer/, current: "page" })).toBeVisible();
    expect(screen.getByRole("link", { name: /^Dashboard/ })).not.toHaveAttribute("aria-current");
  });
});

describe("dashboard", () => {
  it("keeps the homepage to a headline, one line and two actions", () => {
    render(<FeedbackSession><Dashboard /></FeedbackSession>);
    expect(screen.getByRole("heading", { level: 1, name: /clear product decisions/i })).toBeVisible();
    expect(screen.queryByRole("figure")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "See a finished example" })).toBeVisible();
  });

  it("links to feedback and outlines the workspace workflow", () => {
    render(<FeedbackSession><Dashboard /></FeedbackSession>);
    expect(screen.getByRole("link", { name: "Upload Feedback" })).toHaveAttribute("href", "/feedback");
    const workflow = within(screen.getByRole("region", { name: "Feedback workflow" }));
    expect(workflow.getAllByRole("heading", { level: 3 }).map((step) => step.textContent)).toEqual([
      "Upload Feedback", "Analyse Sentiment", "Discover Issues", "Prioritize Actions",
    ]);
  });
});

describe("feature pages", () => {
  it("shows the CSV upload affordance and browser-only processing note", () => {
    const { container } = render(<FeedbackSession><FeedbackPage /></FeedbackSession>);
    expect(screen.getByRole("button", { name: "Browse CSV" })).toBeEnabled();
    expect(screen.getByText(/are processed in this browser/i)).toBeVisible();
    expect(container.querySelector('input[type="file"]')).toHaveAttribute("accept", ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain");
  });

  it("shows the issue empty state and links to feedback import", () => {
    render(<FeedbackSession><IssuesPage /></FeedbackSession>);
    expect(screen.getByRole("heading", { name: "Import feedback to discover groups" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Go to Feedback Analysis" })).toHaveAttribute("href", "/feedback");
  });

  it("shows the prioritization empty state and links to feedback import", () => {
    render(<FeedbackSession><PrioritizationPage /></FeedbackSession>);
    expect(screen.getByRole("heading", { name: "Import feedback to prioritize issues" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Go to Feedback Analysis" })).toHaveAttribute("href", "/feedback");
  });
});
