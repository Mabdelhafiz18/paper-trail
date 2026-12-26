import { useParams, Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useResource } from "../hooks/useResource";
import { formatDate, getPost, getRelated, deletePost } from "../api";
import { useAuth } from "../context/auth";
import PostCard, { Tags } from "../components/PostCard";
import EmptyState from "../components/EmptyState";
import Markdown from "../components/Markdown";

const article = (slug, _, signal) => getPost(slug, signal);
const related = (slug, _, signal) => getRelated(slug, signal);

export default function Post() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { isAuthed } = useAuth();
  const { data: post, error, retry } = useResource(article, slug);
  const { data: others } = useResource(related, slug);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (post) document.title = post.title + " · Paper Trail";
  }, [post]);
  async function remove() {
    if (!window.confirm("Delete this article permanently?")) return;
    setBusy(true);
    try {
      await deletePost(post);
      navigate("/");
    } catch (e) {
      setNotice(e.message);
      setBusy(false);
    }
  }
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ url, title: post.title });
      else {
        await navigator.clipboard.writeText(url);
        setNotice("Link copied");
      }
    } catch (e) {
      if (e.name !== "AbortError") setNotice("Copy this link: " + url);
    }
  }
  if (error)
    return error.status === 404 ? (
      <EmptyState title="Post not found" />
    ) : (
      <EmptyState
        title="Couldn’t load this article"
        retry={retry}
        message={error.message}
      />
    );
  if (!post) return <p role="status">Loading article…</p>;
  return (
    <>
      <article className="reader">
        <Link to="/">All articles</Link>
        <h1>{post.title}</h1>
        <div className="meta">
          {post.author}
          <span>{formatDate(post.published_at)}</span>
          <span>{post.reading_minutes} min read</span>
        </div>
        <Tags tags={post.tags} />
        <div className="actions">
          <button className="quiet" onClick={share}>
            Share
          </button>
          {isAuthed && (
            <>
              <Link to={"/edit/" + post.id}>Edit</Link>
              <button className="quiet" disabled={busy} onClick={remove}>
                Delete
              </button>
            </>
          )}
        </div>
        <p role="status">{notice}</p>
        {post.cover_url && !broken && (
          <img
            className="hero"
            src={post.cover_url}
            alt=""
            onError={() => setBroken(true)}
          />
        )}
        <Markdown contents>{post.body}</Markdown>
      </article>
      {!!others?.length && (
        <section>
          <h2 className="index-title">Related articles</h2>
          {others.map((item) => (
            <PostCard key={item.id} post={item} />
          ))}
        </section>
      )}
    </>
  );
}
