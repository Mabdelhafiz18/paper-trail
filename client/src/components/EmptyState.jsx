import { Link } from "react-router-dom";
export default function EmptyState({ title, message, retry }) {
  return (
    <section className="empty">
      <h2>{title}</h2>
      <p>{message}</p>
      {retry ? (
        <button onClick={retry}>Try again</button>
      ) : (
        <Link to="/">All articles</Link>
      )}
    </section>
  );
}
