import { fetchWithTimeout } from "./fetchWithTimeout";

export type ParlamentumMember = {
  id: string;
  name: string;
  role: string;
  roleLabel: string;
  kind: "president" | "minister" | "governor" | "member";
  avatarUrl: string | null;
  summary: string;
  description: string;
  party: string | null;
  region: string | null;
  profileUrl: string | null;
};

export type ParlamentumMembersFeed = {
  source: string;
  roster?: "government" | "parliament";
  syncedAt: string;
  stateId: string;
  stateName: string;
  congressSeats: number;
  vacantSeats?: number;
  members: ParlamentumMember[];
};

export type MembersRoster = "government" | "parliament";

async function readMembersFeed(
  url: string,
): Promise<ParlamentumMembersFeed | null> {
  try {
    const res = await fetchWithTimeout(url, { cache: "no-store" }, 8_000);
    if (!res.ok) return null;
    const data = (await res.json()) as ParlamentumMembersFeed;
    if (!data || !Array.isArray(data.members)) return null;
    return data;
  } catch {
    return null;
  }
}

export async function fetchParlamentumMembers(
  roster: MembersRoster = "government",
): Promise<ParlamentumMembersFeed> {
  // API first — responses mask remote media URLs as opaque /api/media/k/ keys.
  const live = await readMembersFeed(
    `/api/parlamentum/members?roster=${encodeURIComponent(roster)}`,
  );
  if (live) return live;
  throw new Error("Parliament members unavailable");
}

export async function fetchParlamentumMember(
  id: string,
): Promise<{ member: ParlamentumMember; feed: ParlamentumMembersFeed }> {
  try {
    const live = await fetchWithTimeout(
      `/api/parlamentum/members/${encodeURIComponent(id)}`,
      { cache: "no-store" },
      8_000,
    );
    if (live.ok) {
      const data = await live.json();
      if (data?.member) return data;
    }
  } catch {
    /* fall through */
  }

  for (const roster of ["parliament", "government"] as MembersRoster[]) {
    try {
      const feed = await fetchParlamentumMembers(roster);
      const member = feed.members.find((m) => m.id === id);
      if (member) return { member, feed };
    } catch {
      /* try next */
    }
  }
  throw new Error("Member not found");
}
