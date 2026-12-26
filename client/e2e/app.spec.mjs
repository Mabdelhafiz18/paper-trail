import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const shotsDir = path.join(rootDir, "docs", "screenshots");
const capture = process.env.CAPTURE_SCREENSHOTS === "1";

if (capture) {
  mkdirSync(shotsDir, { recursive: true });
}

async function assertAccessible(page, label) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    results.violations,
    `Accessibility violations on ${label}: ${JSON.stringify(results.violations, null, 2)}`,
  ).toEqual([]);
}

test.describe("Paper Trail full-stack E2E and accessibility", () => {
  test("public feed, search, sort, tag filter, theme toggle, and accessibility", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Articles", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", {
        name: "When two writers choose the same URL",
      }),
    ).toBeVisible();

    await assertAccessible(page, "Home (Desktop Light)");
    if (capture) {
      await page.screenshot({
        path: path.join(shotsDir, "home-light.png"),
        fullPage: false,
      });
    }

    // Switch to dark mode and verify persistence + contrast
    await page.getByRole("button", { name: /Switch to dark mode/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await assertAccessible(page, "Home (Desktop Dark)");
    if (capture) {
      await page.screenshot({
        path: path.join(shotsDir, "home-dark.png"),
        fullPage: false,
      });
    }

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: /Switch to light mode/i }).click();

    // Mobile viewport check
    await page.setViewportSize({ width: 375, height: 812 });
    await assertAccessible(page, "Home (Mobile Light)");
    if (capture) {
      await page.screenshot({
        path: path.join(shotsDir, "mobile-light.png"),
        fullPage: false,
      });
    }

    await page.setViewportSize({ width: 1280, height: 800 });

    // Search and explicit sort
    const search = page.getByRole("searchbox", { name: "Search posts" });
    await search.fill("PostgreSQL");
    await expect(page).toHaveURL(/q=PostgreSQL/);
    await expect(
      page.getByRole("link", { name: "When two writers choose the same URL" }),
    ).toBeVisible();

    await page
      .getByRole("combobox", { name: "Sort posts" })
      .selectOption("newest");
    await expect(page).toHaveURL(/sort=newest/);

    // Filter by tag
    await page.goto("/");
    await page.getByRole("link", { name: "concurrency" }).first().click();
    await expect(page).toHaveURL(/tag=concurrency/);
    await expect(
      page.getByRole("heading", { name: "#concurrency", level: 1 }),
    ).toBeVisible();
  });

  test("article reading, table of contents, related articles, and accessibility", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/posts/two-writers");

    await expect(
      page.getByRole("heading", {
        name: "When two writers choose the same URL",
        level: 1,
      }),
    ).toBeVisible();

    const toc = page.getByRole("navigation", { name: "Table of contents" });
    await expect(toc).toBeVisible();
    const tocLinks = toc.locator("a");
    expect(await tocLinks.count()).toBe(3);

    await expect(
      page.getByRole("heading", { name: "Related articles" }),
    ).toBeVisible();

    await assertAccessible(page, "Article (Desktop Light)");
    if (capture) {
      await page.screenshot({
        path: path.join(shotsDir, "article-light.png"),
        fullPage: false,
      });
    }

    await page.getByRole("button", { name: /Switch to dark mode/i }).click();
    await assertAccessible(page, "Article (Desktop Dark)");
  });

  test("admin login, private draft workflow, publishing, optimistic lock conflict, and delete", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/login");
    await assertAccessible(page, "Login (Desktop Light)");

    await page.getByLabel("Password").fill("test-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByRole("link", { name: "Write a post" }),
    ).toBeVisible();

    // Create a private draft
    await page.getByRole("link", { name: "Write a post" }).click();
    await expect(
      page.getByRole("heading", { name: "Write a post", level: 1 }),
    ).toBeVisible();
    await page.getByLabel("Title").fill("E2E Draft Article");
    await page.getByLabel("Excerpt").fill("Draft excerpt for testing.");
    await page.getByLabel("Tags (comma-separated)").fill("testing, e2e");
    await page
      .getByLabel("Body (Markdown)")
      .fill("## Overview\n\nBody written in Playwright E2E.");

    await assertAccessible(page, "Editor (Desktop Light)");
    if (capture) {
      await page.screenshot({
        path: path.join(shotsDir, "editor-light.png"),
        fullPage: false,
      });
    }

    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page).toHaveURL(/\/edit\/\d+/);
    const editUrl = page.url();
    const postId = editUrl.split("/").pop();

    // Verify private draft does NOT leak to public feed
    const publicRes = await request.get("/api/posts");
    const publicFeed = await publicRes.json();
    expect(
      publicFeed.items.some((item) => item.title === "E2E Draft Article"),
    ).toBe(false);

    // Publish the draft
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page).toHaveURL(/\/posts\/e2e-draft-article/);
    await expect(
      page.getByRole("heading", { name: "E2E Draft Article", level: 1 }),
    ).toBeVisible();

    // Edit and trigger optimistic concurrency conflict (409)
    await page.getByRole("link", { name: "Edit" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("E2E Draft Article");

    // Simulate another tab updating the same post via API
    const loginRes = await request.post("/api/login", {
      data: { password: "test-password" },
    });
    const { token } = await loginRes.json();
    const latestRes = await request.get(`/api/admin/posts/${postId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const latest = await latestRes.json();
    const bumpRes = await request.put(`/api/posts/${postId}`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        title: "Updated From Another Tab",
        excerpt: latest.excerpt,
        tags: latest.tags,
        body: latest.body,
        cover_url: latest.cover_url,
        status: "published",
        revision: latest.revision,
      },
    });
    expect(bumpRes.status()).toBe(200);

    // Current tab attempts save with stale revision -> 409 conflict
    await page.getByLabel("Title").fill("My Local Unsaved Title");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("alert")).toContainText("changed");
    await expect(page.getByLabel("Title")).toHaveValue(
      "My Local Unsaved Title",
    );

    // Reload latest revision and verify updated title appears
    await page.getByRole("button", { name: "Reload latest revision" }).click();
    await expect(page.getByLabel("Title")).toHaveValue(
      "Updated From Another Tab",
    );

    // Navigate to article and delete it
    await page.getByRole("link", { name: "Back to article" }).click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Delete" }).click();
    await expect(page).toHaveURL("/");
  });
});
