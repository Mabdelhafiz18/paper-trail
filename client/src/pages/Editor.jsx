import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { getForEdit, savePost } from "../api";
import EmptyState from "../components/EmptyState";
import Markdown from "../components/Markdown";

const EMPTY_FIELDS = {
  title: "",
  excerpt: "",
  tags: "",
  cover_url: "",
  body: "",
};

function recoveryKey(pathname) {
  return `paper-trail:recovery:${pathname}`;
}

function readRecovery(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed;
  } catch {
    /* storage unavailable */
  }
  return null;
}

function writeRecovery(key, fields) {
  try {
    sessionStorage.setItem(key, JSON.stringify(fields));
  } catch {
    /* storage unavailable */
  }
}

function clearRecovery(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}

function toFields(post) {
  return {
    title: post.title || "",
    excerpt: post.excerpt || "",
    tags: Array.isArray(post.tags) ? post.tags.join(", ") : post.tags || "",
    cover_url: post.cover_url || "",
    body: post.body || "",
  };
}

function hasContent(fields) {
  return Boolean(
    fields.title.trim() ||
    fields.excerpt.trim() ||
    fields.tags.trim() ||
    fields.cover_url.trim() ||
    fields.body.trim(),
  );
}

export default function Editor() {
  const { id } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const storageKey = recoveryKey(pathname);

  const [current, setCurrent] = useState(null);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [loading, setLoading] = useState(Boolean(id));
  const [loadError, setLoadError] = useState(null);
  const [reloadCount, setReloadCount] = useState(0);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [dirty, setDirty] = useState(false);
  const [recovered, setRecovered] = useState(() => readRecovery(storageKey));

  const deferredBody = useDeferredValue(fields.body);
  const savingRef = useRef(false);
  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setLoadError(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    getForEdit(id, controller.signal)
      .then((post) => {
        if (controller.signal.aborted) return;
        setCurrent(post);
        setFields(toFields(post));
        setDirty(false);
        setConflict(false);
        setError("");
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err);
        setLoading(false);
      });
    return () => controller.abort();
  }, [id, reloadCount]);

  function updateField(name, value) {
    setFields((prev) => {
      const next = { ...prev, [name]: value };
      writeRecovery(storageKey, next);
      return next;
    });
    setDirty(true);
    setStatusMessage("");
  }

  // Autosave incomplete drafts only — never publish on a timer.
  const canAutosave =
    dirty &&
    !saving &&
    !conflict &&
    (!current || current.status === "draft") &&
    hasContent(fields);

  useEffect(() => {
    if (!canAutosave) return;
    const timer = setTimeout(async () => {
      if (savingRef.current) return;
      savingRef.current = true;
      const snapshot = fieldsRef.current;
      setStatusMessage("Saving draft…");
      try {
        const saved = await savePost(snapshot, "draft", current || undefined);
        setCurrent(saved);
        if (fieldsRef.current === snapshot) {
          setDirty(false);
          clearRecovery(storageKey);
          setRecovered(null);
          setStatusMessage("Draft saved");
        }
        setError("");
        if (!id) {
          navigate(`/edit/${saved.id}`, { replace: true });
        }
      } catch (err) {
        if (err.status === 409) {
          setConflict(true);
        }
        setError(err.message);
        setStatusMessage("");
      } finally {
        savingRef.current = false;
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [canAutosave, fields, current, storageKey, id, navigate]);

  async function submit(targetStatus) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    setConflict(false);
    setStatusMessage("");
    writeRecovery(storageKey, fields);

    try {
      const saved = await savePost(fields, targetStatus, current || undefined);
      setCurrent(saved);
      setDirty(false);
      clearRecovery(storageKey);
      setRecovered(null);
      if (saved.status === "published") {
        navigate(`/posts/${saved.slug}`);
      } else {
        setStatusMessage("Draft saved");
        if (!id) {
          navigate(`/edit/${saved.id}`, { replace: true });
        }
      }
    } catch (err) {
      if (err.status === 409) {
        setConflict(true);
      }
      setError(err.message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function handleRestore() {
    if (!recovered) return;
    setFields({ ...EMPTY_FIELDS, ...recovered });
    setDirty(true);
    setRecovered(null);
    setStatusMessage("Unsaved changes restored");
  }

  function handleDismissRecovery() {
    clearRecovery(storageKey);
    setRecovered(null);
  }

  if (loadError) {
    return loadError.status === 404 ? (
      <EmptyState
        title="Post not found"
        message="This post may have been deleted."
      />
    ) : (
      <EmptyState
        title="Couldn’t load post"
        message={loadError.message}
        retry={() => setReloadCount((n) => n + 1)}
      />
    );
  }

  if (loading) {
    return <p role="status">Loading editor…</p>;
  }

  const isPublished = current?.status === "published";

  return (
    <section className="editor-page">
      <div className="editor-header">
        <div>
          <Link
            to={isPublished ? `/posts/${current.slug}` : "/drafts"}
            className="back-link"
          >
            {isPublished ? "Back to article" : "All drafts"}
          </Link>
          <h1>
            {id
              ? isPublished
                ? "Edit article"
                : "Edit draft"
              : "Write a post"}
          </h1>
        </div>
        <div className="editor-meta">
          {current && (
            <span className="status-badge" data-status={current.status}>
              {current.status === "published" ? "Published" : "Draft"} · rev{" "}
              {current.revision}
            </span>
          )}
          <span role="status" className="save-status">
            {statusMessage}
          </span>
        </div>
      </div>

      {recovered && (
        <div
          className="recovery-banner"
          role="region"
          aria-label="Draft recovery"
        >
          <p>Unsaved changes from an earlier session were found.</p>
          <div className="recovery-actions">
            <button type="button" onClick={handleRestore}>
              Restore changes
            </button>
            <button
              type="button"
              className="quiet"
              onClick={handleDismissRecovery}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="form-alert" role="alert">
          <p>{error}</p>
          {conflict && id && (
            <button
              type="button"
              className="quiet"
              onClick={() => setReloadCount((n) => n + 1)}
            >
              Reload latest revision
            </button>
          )}
        </div>
      )}

      <form
        className="editor-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit("published");
        }}
      >
        <div className="field">
          <label htmlFor="title">Title</label>
          <input
            id="title"
            value={fields.title}
            maxLength={200}
            onChange={(e) => updateField("title", e.target.value)}
            placeholder="A clear, descriptive title"
          />
        </div>

        <div className="field">
          <label htmlFor="excerpt">Excerpt</label>
          <input
            id="excerpt"
            value={fields.excerpt}
            maxLength={500}
            onChange={(e) => updateField("excerpt", e.target.value)}
            placeholder="One-line summary shown in the article index"
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="tags">Tags (comma-separated)</label>
            <input
              id="tags"
              value={fields.tags}
              maxLength={200}
              onChange={(e) => updateField("tags", e.target.value)}
              placeholder="postgres, architecture, testing"
            />
          </div>

          <div className="field">
            <label htmlFor="cover_url">Cover image URL</label>
            <input
              id="cover_url"
              type="url"
              value={fields.cover_url}
              maxLength={2000}
              onChange={(e) => updateField("cover_url", e.target.value)}
              placeholder="https://… (optional)"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="body">Body (Markdown)</label>
          <textarea
            id="body"
            value={fields.body}
            maxLength={50000}
            onChange={(e) => updateField("body", e.target.value)}
            placeholder="Write your article in Markdown…"
          />
        </div>

        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? "Saving…" : isPublished ? "Save changes" : "Publish"}
          </button>
          {!isPublished && (
            <button
              type="button"
              className="quiet"
              disabled={saving}
              onClick={() => submit("draft")}
            >
              Save draft
            </button>
          )}
        </div>
      </form>

      {deferredBody.trim() && (
        <section className="preview" aria-label="Live preview">
          <h2 className="index-title">Live preview</h2>
          <Markdown>{deferredBody}</Markdown>
        </section>
      )}
    </section>
  );
}
