export type Fields = {
  title: string;
  excerpt: string;
  tags: string;
  body: string;
  cover_url: string;
};
type Status = "published" | "draft";
export type Summary = Omit<Fields, "body" | "tags" | "cover_url"> & {
  id: number;
  revision: number;
  slug: string;
  tags: string[];
  cover_url: string | null;
  author: string;
  status: Status;
  reading_minutes: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
};
type Article = Summary & { body: string };
type Feed = { items: Summary[]; page: number; limit: number; hasMore: boolean };

// The same store drives HTTP headers and React. Storage may be disabled.
let token: string | null = null;
try {
  token = sessionStorage.getItem("token");
} catch {
  /* memory only */
}
const observers = new Set<() => void>();
export function subscribe(listener: () => void) {
  observers.add(listener);
  return () => {
    observers.delete(listener);
  };
}
export function setAuthToken(value: string | null) {
  token = value;
  try {
    if (token) sessionStorage.setItem("token", token);
    else sessionStorage.removeItem("token");
  } catch {
    /* memory only */
  }
  observers.forEach((listener) => listener());
}
export const getAuthToken = () => token;

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
async function request<T>(
  path: string,
  options: RequestInit = {},
  admin = false,
): Promise<T> {
  const headers = new Headers();
  const session = token;
  if (admin && session) headers.set("Authorization", "Bearer " + session);
  if (options.body) headers.set("Content-Type", "application/json");
  const res = await fetch("/api" + path, { ...options, headers });
  if (res.status === 204) return undefined as T;
  if (!res.ok) {
    if (res.status === 401 && admin && session === token) setAuthToken(null);
    const data = await res.json().catch(() => ({}));
    throw new ApiError(
      data.errors?.join(" ") ||
        data.error ||
        "Request failed. Please try again.",
      res.status,
    );
  }
  return res.json();
}

export const login = (password: string) =>
  request<{ token: string }>("/login", {
    method: "POST",
    body: JSON.stringify({ password }),
  });
export const listPosts = (
  query: string,
  drafts: boolean,
  signal: AbortSignal,
) =>
  request<Feed>(
    (drafts ? "/admin/posts" : "/posts") + (query ? "?" + query : ""),
    { signal },
    drafts,
  );
export const getPost = (slug: string, signal: AbortSignal) =>
  request<Article>("/posts/" + encodeURIComponent(slug), { signal });
export const getRelated = (slug: string, signal: AbortSignal) =>
  request<Summary[]>("/posts/" + encodeURIComponent(slug) + "/related", {
    signal,
  });
export const getForEdit = (id: string, signal: AbortSignal) =>
  request<Article>("/admin/posts/" + encodeURIComponent(id), { signal }, true);
export function savePost(fields: Fields, status: Status, current?: Article) {
  return request<Article>(
    current ? "/posts/" + current.id : "/posts",
    {
      method: current ? "PUT" : "POST",
      body: JSON.stringify({ ...fields, status, revision: current?.revision }),
    },
    true,
  );
}
export const deletePost = (post: Summary) =>
  request<void>(
    "/posts/" + post.id + "?revision=" + post.revision,
    { method: "DELETE" },
    true,
  );

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
