import { Link } from "react-router-dom";

export function SimplePage({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div className="page">
      <h1>{title}</h1>
      <p>{body}</p>
      <p>
        <Link to="/">← Back home</Link>
      </p>
    </div>
  );
}
