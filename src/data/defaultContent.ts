import { INSTITUTIONS } from "./institutions";

export type EditablePage = {
  title: string;
  blurb: string;
  body: string;
};

export type SiteContent = {
  siteTitle: string;
  motto: string;
  tagline: string;
  coatOfArmsUrl: string;
  kingPortraitUrl: string;
  youtubeUrl: string;
  discordUrl: string;
  wikiUrl: string;
  countryUrl: string;
  proclamationTitle: string;
  proclamationBody: string;
  pages: Record<string, EditablePage>;
};

function institutionPages(): Record<string, EditablePage> {
  const pages: Record<string, EditablePage> = {};
  for (const item of INSTITUTIONS) {
    pages[item.id] = {
      title: item.title,
      blurb: item.blurb,
      body: item.body,
    };
  }
  return pages;
}

export const DEFAULT_CONTENT: SiteContent = {
  siteTitle: "THE BRITISH EMPIRE IN PARLAMENTUM",
  motto: "PRO REGE ET LIBERTATE",
  tagline: "Crown, Parliament, and Liberty across the Seas",
  coatOfArmsUrl: "/assets/coat-of-arms.png",
  kingPortraitUrl: "",
  youtubeUrl: "https://www.youtube.com/@NewfoundlandBroadcastingComp",
  discordUrl: "https://discord.gg/sNjAyqJCFh",
  wikiUrl: "https://parlamentum-org.fandom.com/wiki/Dominion_of_Newfoundland",
  countryUrl: "https://parlamentum.org/country/cmvtaocwz9jbr9nz5x0msznat",
  proclamationTitle: "A Declaration of National Purpose",
  proclamationBody:
    "By the grace of the Crown and the consent of Parliament, the Empire stands for order, liberty, and the defence of its realms across the seas. Let every citizen know the Sovereign's will is matched by the people's voice.",
  pages: {
    ...institutionPages(),
    about: {
      title: "About the Empire",
      blurb: "",
      body: "Official pages for the royal family and imperial institutions. Content can be updated in Admin.",
    },
    citizenship: {
      title: "Citizenship",
      blurb: "",
      body: "Apply for Dominion citizenship on this site. An administrator reviews each application; once approved, you may use the Imperial chat and cast ballots on public votes.",
    },
    contact: {
      title: "Contact",
      blurb: "",
      body: "Reach the Empire through Discord and YouTube from the footer, or open the Parlamentum country page.",
    },
  },
};

export const ADMIN_PAGE_CHOICES: Array<{
  id: string;
  label: string;
  kind: "home" | "page" | "votes" | "citizens";
}> = [
  { id: "home", label: "Home / Site settings", kind: "home" },
  { id: "citizens", label: "Citizenship applications", kind: "citizens" },
  { id: "votes", label: "Public votes", kind: "votes" },
  { id: "crown", label: "The Crown", kind: "page" },
  { id: "government", label: "The Royal Government", kind: "page" },
  { id: "household", label: "Peers and Orders of the Empire", kind: "page" },
  { id: "commons", label: "Parliament / House of Commons", kind: "page" },
  { id: "military", label: "Armed Forces", kind: "page" },
  { id: "foreign", label: "Colonial Office", kind: "page" },
  { id: "lawbook", label: "Imperial Lawbook", kind: "page" },
  { id: "territories", label: "Courts", kind: "page" },
  { id: "about", label: "About the Empire", kind: "page" },
  { id: "citizenship", label: "Citizenship", kind: "page" },
  { id: "contact", label: "Contact", kind: "page" },
];
