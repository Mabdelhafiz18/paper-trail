// @vitest-environment jsdom
import { afterEach, it, expect, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { setAuthToken } from "./api";
import App from "./App";

const article = {
  id: 3,
  slug: "hello",
  title: "Tiny changes",
  revision: 2,
  body: "## intro_one\n## Results\n## Results",
  tags: ["js"],
  status: "published",
  published_at: "2025-10-09",
  reading_minutes: 1,
};
const reply = (data, status = 200) => Response.json(data, { status });
function openPage(path, fetcher, auth = false) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (...args) => fetcher(...args)),
  );
  if (auth) setAuthToken("test");
  return render(
    <MemoryRouter
      initialEntries={[path]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <App />
    </MemoryRouter>,
  );
}
afterEach(() => {
  cleanup();
  setAuthToken(null);
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

it("honors the URL and preserves explicit newest ordering during a search", async () => {
  openPage("/?q=postgres&sort=newest&page=2", () =>
    reply({ items: [article], page: 2, hasMore: false }),
  );
  await screen.findByText(article.title);
  expect(screen.getByRole("searchbox").value).toBe("postgres");
  expect(fetch.mock.calls[0][0]).toContain("sort=newest");
  expect(fetch.mock.calls[0][0]).toContain("page=2");
});
it("offers a retry on an outage instead of claiming the article is gone", async () => {
  openPage("/posts/hello", () => reply({ error: "Unavailable" }, 503));
  await screen.findByText("Try again");
  expect(screen.queryByText("Post not found")).toBeNull();
});
it("uses rendered heading anchors including repeated and underscored headings", async () => {
  openPage("/posts/hello", (url) =>
    reply(url.endsWith("related") ? [] : article),
  );
  const toc = await screen.findByRole("navigation", {
    name: "Table of contents",
  });
  const ids = [...toc.querySelectorAll("a")].map((a) => a.hash.slice(1));
  expect(new Set(ids).size).toBe(3);
  ids.forEach((id) => expect(document.getElementById(id)).toBeTruthy());
});
it("loads one article by id and sends its revision, keeping edits after stale writes", async () => {
  openPage(
    "/edit/3",
    (url) =>
      url === "/api/admin/posts/3"
        ? reply(article)
        : reply({ error: "Conflict" }, 409),
    true,
  );
  const input = await screen.findByLabelText("Title");
  fireEvent.change(input, { target: { value: "Local" } });
  fireEvent.click(screen.getByText("Save changes"));
  await screen.findByRole("alert");
  expect(input.value).toBe("Local");
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).revision).toBe(2);
});
it("recovers unsaved text after expired authentication", async () => {
  openPage(
    "/new",
    (url) =>
      url === "/api/login"
        ? reply({ token: "fresh" })
        : reply({ error: "expired" }, 401),
    true,
  );
  fireEvent.change(await screen.findByLabelText("Title"), {
    target: { value: "My recovered title" },
  });
  fireEvent.click(screen.getByText("Save draft"));
  fireEvent.change(await screen.findByLabelText("Password"), {
    target: { value: "demo" },
  });
  fireEvent.click(screen.getByText("Sign in"));
  fireEvent.click(await screen.findByText("Restore changes"));
  expect(screen.getByLabelText("Title").value).toBe("My recovered title");
});
it("autosaves incomplete drafts and never publishes on a timer", async () => {
  const draft = { ...article, title: "Started", body: "", status: "draft" };
  openPage("/new", () => reply(draft), true);
  fireEvent.change(await screen.findByLabelText("Title"), {
    target: { value: "Started" },
  });
  await waitFor(() => expect(fetch).toHaveBeenCalled(), { timeout: 3000 });
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
    status: "draft",
    title: "Started",
  });
});
