import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { listPosts } from "../api";
import EmptyState from "../components/EmptyState";
import PostCard from "../components/PostCard";
import { useResource } from "../hooks/useResource";

function Search({ params, change }) {
  const query = params.get("q") || "";
  const [text, setText] = useState(query);
  const [prevQuery, setPrevQuery] = useState(query);

  if (query !== prevQuery) {
    setPrevQuery(query);
    setText(query);
  }

  useEffect(() => {
    if (text === query) return;
    const timer = setTimeout(() => change({ q: text.trim(), sort: null }), 300);
    return () => clearTimeout(timer);
  }, [text, query, change]);

  return (
    <div className="controls">
      <label className="search">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 7 7" />
        </svg>
        <input
          type="search"
          aria-label="Search posts"
          placeholder="Search articles"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <select
        aria-label="Sort posts"
        value={params.get("sort") || (query ? "relevance" : "newest")}
        onChange={(e) => change({ sort: e.target.value })}
      >
        {query && <option value="relevance">Relevance</option>}
        <option value="newest">Newest</option>
        <option value="oldest">Oldest</option>
        <option value="most-tags">Most tags</option>
      </select>
    </div>
  );
}

export default function Home({ drafts = false }) {
  const { tag } = useParams();
  const [params, setParams] = useSearchParams();
  const filters = new URLSearchParams(params);
  if (tag) filters.set("tag", tag);
  const { data, error, retry } = useResource(
    listPosts,
    filters.toString(),
    drafts,
  );

  const change = useCallback(
    (updates) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("page");
          for (const [key, value] of Object.entries(updates)) {
            if (value) next.set(key, String(value));
            else next.delete(key);
          }
          return next;
        },
        { replace: "q" in updates },
      );
    },
    [setParams],
  );

  const topic = filters.get("tag");
  const feature = !drafts && !filters.toString() && data?.items[0];
  const heading = drafts
    ? "Drafts"
    : topic
      ? "#" + topic
      : params.has("q")
        ? "Search results"
        : "Articles";

  return (
    <>
      <div className="toolbar">
        <h1>{heading}</h1>
        {!drafts && <Search params={params} change={change} />}
      </div>
      {topic && <Link to="/">Clear topic</Link>}
      <div role="status" className="sr-only">
        {!data && !error
          ? "Loading articles"
          : data
            ? data.items.length + " on this page"
            : "Could not load articles"}
      </div>
      {error ? (
        <EmptyState
          title="Couldn’t load articles"
          message={error.message}
          retry={retry}
        />
      ) : !data ? (
        <div className="skeleton" />
      ) : !data.items.length ? (
        <EmptyState
          title={
            drafts
              ? "No drafts yet"
              : filters.toString()
                ? "No matches"
                : "No articles yet"
          }
          message={
            drafts
              ? "Start a new post to save your first draft."
              : filters.toString()
                ? "Try a different search or clear your filters."
                : "Check back for the first article."
          }
        />
      ) : (
        <>
          {feature && <PostCard post={feature} feature />}
          {feature && data.items.length > 1 && (
            <h2 className="index-title">More articles</h2>
          )}
          <section aria-label={heading}>
            {data.items.slice(feature ? 1 : 0).map((post) => (
              <PostCard post={post} key={post.id} />
            ))}
          </section>
        </>
      )}
      {data && (data.page > 1 || data.hasMore) && (
        <nav className="pagination" aria-label="Pagination">
          {data.page > 1 && (
            <button onClick={() => change({ page: data.page - 1 })}>
              Previous page
            </button>
          )}
          Page {data.page}
          {data.hasMore && (
            <button onClick={() => change({ page: data.page + 1 })}>
              Next page
            </button>
          )}
        </nav>
      )}
    </>
  );
}
