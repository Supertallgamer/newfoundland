import { useEffect, useState } from "react";
import {
  fetchParlamentumState,
  formatElectionStatus,
  type ParlamentumState,
} from "../lib/parlamentumState";

export function LiveParlamentumPanel({
  variant,
}: {
  variant: "parliament" | "government" | "territories";
}) {
  const [state, setState] = useState<ParlamentumState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchParlamentumState()
      .then((data) => {
        if (!cancelled) {
          setState(data);
          setError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setState(null);
          setError(err.message || "Could not load Parlamentum data");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <p className="news-status" role="status">
        Fetching live Parlamentum records…
      </p>
    );
  }

  if (error || !state) {
    return (
      <p className="news-status error" role="alert">
        {error || "Parlamentum data unavailable"}
      </p>
    );
  }

  if (variant === "parliament") {
    return (
      <section className="institution-block">
        <h2>Live from Parlamentum</h2>
        <p className="note">
          {state.name}
          {state.capital?.name ? ` · Capital ${state.capital.name}` : ""}
          {state.citizenCount != null ? ` · ${state.citizenCount} citizens` : ""}
        </p>
        <div className="institution-split">
          <article className="panel">
            <h3>Chamber</h3>
            <p>
              Government form: <strong>{state.government}</strong>
              <br />
              Seats in Congress: <strong>{state.congressSeats}</strong>
              <br />
              Registered parties: <strong>{state.partyCount}</strong>
              {state.ideology ? (
                <>
                  <br />
                  Ideology: <strong>{state.ideology}</strong>
                </>
              ) : null}
            </p>
          </article>
          <article className="panel">
            <h3>Elections</h3>
            <p>
              Parliamentary:{" "}
              <strong>
                {formatElectionStatus(state.elections?.parliamentary ?? null)}
              </strong>
              <br />
              Presidential:{" "}
              <strong>
                {formatElectionStatus(state.elections?.presidential ?? null)}
              </strong>
            </p>
          </article>
        </div>
        {state.syncedAt ? (
          <p className="note" style={{ marginTop: "0.8rem" }}>
            Synced {new Date(state.syncedAt).toLocaleString("en-GB")}
            {state.source?.includes("live") ? " · live" : " · cached"}
          </p>
        ) : null}
      </section>
    );
  }

  if (variant === "government") {
    return (
      <section className="institution-block">
        <h2>Chamber summary</h2>
        <p className="note">
          {state.name}
          {state.congressSeats
            ? ` · ${state.congressSeats} seats in Congress`
            : ""}
          {state.partyCount != null
            ? ` · ${state.partyCount} registered parties`
            : ""}
        </p>
      </section>
    );
  }

  return (
    <section className="institution-block">
      <h2>Provinces from Parlamentum</h2>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Province</th>
              <th>Status</th>
              <th>Date of ascension</th>
              <th>Governor</th>
            </tr>
          </thead>
          <tbody>
            {state.regions.map((region) => (
              <tr key={region.id}>
                <td>
                  {region.name}
                  <span className="note"> · {region.residents} residents</span>
                </td>
                <td>{region.autonomy ? "Autonomous" : "Province"}</td>
                <td>
                  {region.autonomy?.since
                    ? new Date(region.autonomy.since).toLocaleDateString("en-GB")
                    : "Founding territory"}
                </td>
                <td>{provinceGovernor(region, state)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Newfoundland’s governor is the president; other provinces use autonomy governors. */
function provinceGovernor(
  region: ParlamentumState["regions"][number],
  state: ParlamentumState,
): string {
  if (region.autonomy?.governor?.name) return region.autonomy.governor.name;
  if (/newfoundland/i.test(region.name)) {
    return state.president?.name || "—";
  }
  return "—";
}

