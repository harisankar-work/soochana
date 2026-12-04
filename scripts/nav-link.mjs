// Phones show short tab labels ("Issues"), wider screens the full name ("Issue Explorer").
// The accessible name is whichever label is visible, so match either.
const shortLabels = { Dashboard: "Home", "Feedback Analysis": "Feedback", "Issue Explorer": "Issues", Prioritization: "Priorities" };

export function navLink(page, name) {
  const short = shortLabels[name];
  const pattern = short ? new RegExp(`^(${name}|${short})$`) : new RegExp(`^${name}$`);
  return page.getByRole("navigation").getByRole("link", { name: pattern });
}
