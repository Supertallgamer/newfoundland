import { Link } from "react-router-dom";
import { ExternalImage } from "../components/ExternalImage";
import { LiveParlamentumPanel } from "../components/LiveParlamentum";
import { ParliamentMembers } from "../components/ParliamentMembers";
import type { SiteContent } from "../data/defaultContent";
import type { Institution } from "../data/institutions";
import { LAWS, PEERS_AND_ORDERS } from "../data/institutions";

export function InstitutionPage({
  institution,
  content,
}: {
  institution: Institution;
  content: SiteContent;
}) {
  const page = content.pages[institution.id] || {
    title: institution.title,
    blurb: institution.blurb,
    body: institution.body,
  };

  return (
    <div className="page institution-page">
      <p className="news-breadcrumb">
        <Link to="/#empire">Imperial Institutions</Link>
        <span aria-hidden> / </span>
        <span>{page.title}</span>
      </p>
      <h1>{page.title}</h1>
      {page.blurb ? <p className="institution-blurb">{page.blurb}</p> : null}
      <p>{page.body}</p>

      {institution.id === "crown" ? (
        <CrownSection portraitUrl={content.kingPortraitUrl} />
      ) : null}
      {institution.id === "government" ? (
        <>
          <GovernmentSection />
          <ParliamentMembers roster="government" />
          <LiveParlamentumPanel variant="government" />
        </>
      ) : null}
      {institution.id === "household" ? <PeersSection /> : null}
      {institution.id === "commons" ? (
        <>
          <CommonsSection />
          <LiveParlamentumPanel variant="parliament" />
        </>
      ) : null}
      {institution.id === "military" ? <ForcesSection /> : null}
      {institution.id === "foreign" ? <ForeignSection /> : null}
      {institution.id === "territories" ? (
        <LiveParlamentumPanel variant="territories" />
      ) : null}
      {institution.id === "lawbook" ? <LawbookSection /> : null}

      <p className="institution-back">
        <Link className="btn btn-cream" to="/#empire">
          ← Back to institutions
        </Link>
      </p>
    </div>
  );
}

function CrownSection({ portraitUrl }: { portraitUrl: string }) {
  return (
    <section className="institution-block">
      <h2>The King and Royal Household</h2>
      <p>
        The Sovereign stands at the centre of the Empire. The Royal Household
        serves the King in ceremony and counsel. A formal state portrait will
        appear below once Jonas supplies the image URL.
      </p>
      {portraitUrl ? (
        <figure className="state-portrait">
          <ExternalImage
            src={portraitUrl}
            alt="State portrait of the King"
            width={640}
            height={800}
          />
          <figcaption>Official state portrait</figcaption>
        </figure>
      ) : (
        <div className="portrait-placeholder">
          State portrait pending — paste an imgbb <code>i.ibb.co</code> link in
          Admin → Home / Site settings.
        </div>
      )}
    </section>
  );
}

function GovernmentSection() {
  return (
    <section className="institution-block">
      <h2>Prime Minister and ministries</h2>
      <div className="institution-split">
        <article className="panel">
          <h3>Prime Minister</h3>
          <p>
            The Prime Minister leads His Majesty&apos;s Government, answers to
            Parliament, and coordinates the ministries of the realm. Name and
            contact can be filled in as the ministry list is confirmed.
          </p>
        </article>
        <article className="panel">
          <h3>Duties and contact</h3>
          <p>
            Each ministry holds a defined portfolio — home affairs, trade,
            defence liaison, and so on. For public enquiries use Discord or the
            Parlamentum country page until office contacts are published here.
          </p>
        </article>
      </div>
    </section>
  );
}

function PeersSection() {
  return (
    <section className="institution-block">
      <h2>Peers and Orders</h2>
      <p>
        Nobility and Orders of the Empire are recorded below — players who hold
        a title or have received an Order.
      </p>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Title / Order</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {PEERS_AND_ORDERS.map((row) => (
              <tr key={`${row.name}-${row.honour}`}>
                <td>{row.name}</td>
                <td>{row.honour}</td>
                <td>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CommonsSection() {
  return (
    <>
      <section className="institution-block">
        <h2>About Parliament</h2>
        <ul className="institution-list">
          <li>
            The Commons is the elected voice of the people within Parliament.
          </li>
          <li>
            Members sit for Newfoundland and the wider imperial interest.
          </li>
          <li>
            Legislation, confidence, and debate pass through this chamber.
          </li>
        </ul>
      </section>
      <ParliamentMembers roster="parliament" />
    </>
  );
}

function ForcesSection() {
  return (
    <section className="institution-block">
      <h2>Army and Navy</h2>
      <div className="institution-split">
        <article className="panel">
          <h3>Army</h3>
          <p>
            The Army holds the land defence of the Dominion — garrisons,
            regiments, and the protection of the provinces under the Crown.
          </p>
        </article>
        <article className="panel">
          <h3>Navy</h3>
          <p>
            The Navy keeps the sea lanes and harbours. Squadrons and coastal
            commands answer for the defence of Newfoundland and imperial waters.
          </p>
        </article>
      </div>
    </section>
  );
}

function ForeignSection() {
  return (
    <section className="institution-block">
      <h2>Contact and policy</h2>
      <div className="institution-split">
        <article className="panel">
          <h3>Who to contact</h3>
          <p>
            Diplomatic correspondence should go to the Foreign Minister of the
            Empire. For quick contact use Discord or the Parlamentum country
            page from the site footer.
          </p>
        </article>
        <article className="panel">
          <h3>General foreign policy</h3>
          <p>
            The Empire seeks orderly relations, defence of the realm, and honour
            among nations. Detailed treaties and current missions can be posted
            here as they are settled.
          </p>
        </article>
      </div>
    </section>
  );
}

function LawbookSection() {
  return (
    <section className="institution-block">
      <h2>Laws and decrees</h2>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name of the law</th>
              <th>Date of introduction</th>
              <th>Status</th>
              <th>Sort of law</th>
            </tr>
          </thead>
          <tbody>
            {LAWS.map((row) => (
              <tr key={`${row.name}-${row.introduced}`}>
                <td>{row.name}</td>
                <td>{row.introduced}</td>
                <td>{row.status}</td>
                <td>{row.kind}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
