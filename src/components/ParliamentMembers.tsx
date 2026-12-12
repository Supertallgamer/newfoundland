import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalImage } from "./ExternalImage";
import {
  fetchParlamentumMembers,
  type MembersRoster,
  type ParlamentumMember,
  type ParlamentumMembersFeed,
} from "../lib/parlamentumMembers";

function isPartyLeader(member: ParlamentumMember): boolean {
  return (
    member.role === "LEADER" ||
    /party leader/i.test(member.roleLabel || "")
  );
}

function isGovernor(member: ParlamentumMember): boolean {
  return (
    member.kind === "governor" ||
    member.role === "GOVERNOR" ||
    /^governor\b/i.test(member.roleLabel || "")
  );
}

/** Leaders first, then other members; alphabetical within each group. */
function sortMembers(members: ParlamentumMember[]): ParlamentumMember[] {
  return [...members].sort((a, b) => {
    const aLead = isPartyLeader(a) ? 0 : 1;
    const bLead = isPartyLeader(b) ? 0 : 1;
    if (aLead !== bLead) return aLead - bLead;
    return a.name.localeCompare(b.name);
  });
}

export function ParliamentMembers({
  roster = "parliament",
}: {
  roster?: MembersRoster;
}) {
  const [feed, setFeed] = useState<ParlamentumMembersFeed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchParlamentumMembers(roster)
      .then((data) => {
        if (!cancelled) {
          setFeed(data);
          setError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setFeed(null);
          setError(err.message || "Could not load members");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [roster]);

  const members = useMemo(
    () => (feed ? sortMembers(feed.members) : []),
    [feed],
  );

  const { officers, governors } = useMemo(() => {
    if (roster !== "government") {
      return { officers: members, governors: [] as ParlamentumMember[] };
    }
    const gov: ParlamentumMember[] = [];
    const rest: ParlamentumMember[] = [];
    for (const m of members) {
      if (isGovernor(m)) gov.push(m);
      else rest.push(m);
    }
    return { officers: rest, governors: gov };
  }, [members, roster]);

  const isGovernment = roster === "government";

  if (loading) {
    return (
      <p className="news-status" role="status">
        {isGovernment
          ? "Loading government officers…"
          : "Loading parliament members…"}
      </p>
    );
  }

  if (error || !feed) {
    return (
      <p className="news-status error" role="alert">
        {error || "Members unavailable"}
      </p>
    );
  }

  return (
    <>
      <section className="institution-block parliament-members">
        <h2>{isGovernment ? "Government officers" : "Current members"}</h2>
        <p>
          {isGovernment ? (
            <>
              Prime Minister and cabinet of <strong>{feed.stateName}</strong>{" "}
              from Parlamentum.
            </>
          ) : (
            <>
              Full Commons roster of <strong>{feed.stateName}</strong> from
              Parlamentum
              {feed.congressSeats
                ? ` · ${feed.members.length} sitting of ${feed.congressSeats} seats`
                : ""}
              {feed.vacantSeats ? ` · ${feed.vacantSeats} vacant` : ""}.
            </>
          )}{" "}
          Select a name for their portrait and fuller note.
        </p>
        {officers.length === 0 ? (
          <p className="note">
            {isGovernment
              ? "No cabinet officers are listed yet."
              : "No members are listed yet."}
          </p>
        ) : (
          <ul className="member-grid">
            {officers.map((member) => (
              <li key={member.id}>
                <MemberCard member={member} roster={roster} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {isGovernment ? (
        <section className="institution-block parliament-members">
          <h2>Governors</h2>
          <p>
            Provincial governors under the Crown for{" "}
            <strong>{feed.stateName}</strong>. Listed apart from the cabinet
            above.
          </p>
          {governors.length === 0 ? (
            <p className="note">No governors are listed yet.</p>
          ) : (
            <ul className="member-grid">
              {governors.map((member) => (
                <li key={member.id}>
                  <MemberCard member={member} roster={roster} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </>
  );
}

function MemberCard({
  member,
  roster,
}: {
  member: ParlamentumMember;
  roster: MembersRoster;
}) {
  const initial = (member.name || "?").slice(0, 1).toUpperCase();
  const fallback = (
    <span className="member-avatar-fallback" aria-hidden>
      {initial}
    </span>
  );

  return (
    <Link
      className="member-card"
      to={`/parliament/members/${member.id}?from=${roster}`}
    >
      <div className="member-avatar" aria-hidden>
        {member.avatarUrl ? (
          <ExternalImage
            src={member.avatarUrl}
            alt=""
            width={72}
            height={72}
            fallback={fallback}
          />
        ) : (
          fallback
        )}
      </div>
      <div className="member-card-copy">
        <strong>{member.name}</strong>
        <span className="member-role">{member.roleLabel}</span>
        <span className="member-summary">{member.summary}</span>
      </div>
    </Link>
  );
}
