export type Institution = {
  id: string;
  path: string;
  title: string;
  blurb: string;
  body: string;
};

export type PeerRecord = {
  name: string;
  honour: string;
  note: string;
};

export type TerritoryRecord = {
  name: string;
  status: "Province" | "Autonomous";
  ascended: string;
};

export type LawRecord = {
  name: string;
  introduced: string;
  status: "Active" | "Repealed" | "Pending";
  kind: "Law" | "Decree";
};

export const PEERS_AND_ORDERS: PeerRecord[] = [
  {
    name: "To be entered",
    honour: "Peerage / Order",
    note: "List players who hold a title or Order of the Empire.",
  },
];

export const TERRITORIES: TerritoryRecord[] = [
  {
    name: "Newfoundland",
    status: "Province",
    ascended: "Foundation of the Dominion",
  },
  {
    name: "Prince Edward Island",
    status: "Autonomous",
    ascended: "Recent autonomy within the Dominion",
  },
  {
    name: "Victoria Island",
    status: "Autonomous",
    ascended: "Recent autonomy within the Dominion",
  },
];

export const LAWS: LawRecord[] = [
  {
    name: "To be entered",
    introduced: "—",
    status: "Pending",
    kind: "Law",
  },
];

/** Top feature offices + institution directory pages. */
export const INSTITUTIONS: Institution[] = [
  {
    id: "crown",
    path: "/crown",
    title: "The Crown",
    blurb: "The King and Royal Household",
    body: "The Crown is the heart of the Empire. This page introduces the King, the Royal Household around him, and — when supplied — the official state portrait of the Sovereign.",
  },
  {
    id: "government",
    path: "/government",
    title: "The Royal Government",
    blurb: "Prime Minister and ministries",
    body: "The Royal Government is led by the Prime Minister and the ministries that carry out the day-to-day duties of the realm. Here visitors find who governs, what each office does, and how to make contact.",
  },
  {
    id: "household",
    path: "/peers-and-orders",
    title: "Peers and Orders of the Empire",
    blurb: "Nobility and Orders",
    body: "This page records the peerage and the Orders of the Empire — who holds a title, who has been admitted to an Order, and how honour is conferred under the Crown.",
  },
  {
    id: "commons",
    path: "/parliament",
    title: "Parliament",
    blurb: "House of Commons",
    body: "Parliament is the elected voice of the realm. This page gives a short account of how the Commons works and lists current members with their parties.",
  },
  {
    id: "military",
    path: "/armed-forces",
    title: "Armed Forces",
    blurb: "Army and Navy",
    body: "The Armed Forces of the Empire comprise the Army and the Navy. This page holds a short guide to their organisation, purpose, and place in the defence of Newfoundland and the wider realm.",
  },
  {
    id: "foreign",
    path: "/foreign-office",
    title: "Colonial Office",
    blurb: "The Empire and its Dominions",
    body: "The Colonial Office speaks for the Empire and its Dominions. Use this page to learn the standing foreign policy and which minister to contact for diplomatic business.",
  },
  {
    id: "lawbook",
    path: "/lawbook",
    title: "Imperial Lawbook",
    blurb: "Laws and the Constitution",
    body: "An oversight of the Empire's written law. Statutes and decrees are listed below with the date they were introduced, whether they remain active, and whether each is a Law or a Decree.",
  },
  {
    id: "territories",
    path: "/territories",
    title: "Courts",
    blurb: "Justice under the Crown",
    body: "The Courts uphold justice under the Crown. This page records the provinces of the realm and how law is administered across Newfoundland and its territories.",
  },
];

/** Homepage institution directory (excludes Crown / Government feature pages). */
export const DIRECTORY_INSTITUTIONS = INSTITUTIONS.filter(
  (item) => !["crown", "government"].includes(item.id),
);

export function getInstitution(path: string): Institution | undefined {
  return INSTITUTIONS.find((item) => item.path === path);
}
