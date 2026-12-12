/**
 * Site changelog.
 *
 * Workflow with Branko18 / Jonas:
 * 1. We code features on a branch first.
 * 2. When you say we will update / publish the site, that ships as a new
 *    version entry here (bump the version, list what landed).
 * 3. Until you call an update, work stays unreleased in the changelog.
 */

export type ChangelogEntry = {
  version: string;
  date: string;
  title: string;
  highlights: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "1.0.0",
    date: "2026-12-11",
    title: "Dominion site launch",
    highlights: [
      "Imperial home with coat of arms, motto, and proclamation teaser",
      "Full Imperial Proclamation page",
      "Institution pages: Crown, Government, Peers & Orders, Parliament, Colonial Office, Courts, Lawbook, Empire",
      "Live Parlamentum country link, wiki, YouTube, and Discord in the chrome",
      "National News from The Newfoundland Evening Herald (latest article + archive)",
      "Parliament members directory and member detail pages",
      "Admin console for live copy edits, public votes, and citizenship approvals",
      "Citizenship applications (apply → pending → admin approve or decline)",
      "Citizen sign-in that stays signed in after closing the browser (180-day session)",
      "Imperial chat for approved citizens",
      "Public votes / referenda published by admins only",
      "Phone and iPad layouts tuned for touch",
      "Changelog page tracking each published update",
      "Staff accounts: admins share citizenship access; Admin shortcut in the chrome",
      "Chat staff tags — Admin (blue) and Developer (purple) for SuperTallGamer",
    ],
  },
];

export function latestChangelogVersion(): string {
  return CHANGELOG[0]?.version || "0.0.0";
}
