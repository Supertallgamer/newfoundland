import { fetchWithTimeout } from "./fetchWithTimeout";

export const NEWFOUNDLAND_STATE_ID = "cmvtaocwz9jbr9nz5x0msznat";

export type ParlamentumMinister = {
  role: string;
  player: { id: string; name: string; avatarUrl?: string | null } | null;
};

export type ParlamentumRegion = {
  id: string;
  name: string;
  residents: number;
  autonomy: null | {
    since: string;
    governor?: { id: string; name: string } | null;
  };
};

export type ParlamentumElectionBlock = {
  status: string;
  opensAt: string;
  closesAt: string;
  votes: number;
};

export type ParlamentumState = {
  id: string;
  name: string;
  government: string;
  ideology: string | null;
  congressSeats: number;
  partyCount: number;
  flagUrl: string | null;
  president: { id: string; name: string; avatarUrl?: string | null } | null;
  ministers: ParlamentumMinister[];
  regions: ParlamentumRegion[];
  elections: {
    parliamentary: ParlamentumElectionBlock | null;
    presidential: ParlamentumElectionBlock | null;
  } | null;
  capital: { name: string; slug: string } | null;
  citizenCount?: number;
  syncedAt?: string;
  source?: string;
};

export function ministerRoleLabel(role: string): string {
  const map: Record<string, string> = {
    INTERIOR: "Interior",
    FOREIGN: "Foreign",
    FINANCE: "Finance",
    DEFENSE: "Defence",
    PRESIDENT: "Prime Minister / President",
    GOVERNOR: "Governor",
  };
  return map[role] || role;
}

export function formatElectionStatus(block: ParlamentumElectionBlock | null): string {
  if (!block) return "None scheduled";
  return `${block.status} · ${block.votes} votes`;
}

export async function fetchParlamentumState(): Promise<ParlamentumState> {
  try {
    const live = await fetchWithTimeout(
      "/api/parlamentum/state",
      { cache: "no-store" },
      8_000,
    );
    if (live.ok) {
      const data = await live.json();
      if (data?.id || data?.name) return data;
    }
  } catch {
    /* fall through */
  }

  throw new Error("Parlamentum state unavailable");
}
