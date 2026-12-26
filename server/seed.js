import "dotenv/config";
import { fileURLToPath } from "node:url";
import { pool } from "./db.js";

const entries = [
  [
    "two-writers",
    "When two writers choose the same URL",
    "A race between a SELECT and an INSERT, and the small change that lets PostgreSQL settle it.",
    ["postgres", "concurrency"],
    `## An empty result is not a reservation

Two tabs send a story called *Small Hours*. Each checks the slug, sees an empty result and starts writing. One tab wins. The other used to show an error, even though both tabs did exactly what the editor allowed.

## Let the database decide

Keep the unique constraint. Ask the write itself to tell you whether it won.

\`\`\`sql
INSERT INTO posts (slug, title, body, published_at)
VALUES ($1, $2, $3, now())
ON CONFLICT (slug) DO NOTHING
RETURNING id, slug;
\`\`\`

If the result has no row, retry with a suffix. A small fixed budget puts a ceiling on the number of attempts. Only retry the constraint you understand.

## Make the test overlap

Start twelve requests together. Check the status of every response, then count distinct slugs in the database. Twelve successful responses alone cannot prove twelve different stories survived.`,
  ],
  [
    "revision-number",
    "The tab I forgot to close",
    "A revision number can protect an afternoon of edits from yesterday’s browser tab.",
    ["concurrency", "design"],
    "Open the same draft twice. Save a paragraph in the first tab, then try saving the old copy in the second.\n\n## A small promise\n\nEvery update carries the revision it read. The database checks it while applying the change. A stale revision leaves the stored paragraph intact.\n\nThe editor still owns the words on screen. Keep them available for copying before asking for a reload.",
  ],
  [
    "smaller-feed",
    "The weight of a reading list",
    "A title and a date are cheap. A thousand full Markdown documents are a different story.",
    ["performance", "postgres"],
    "The first article card only needs a title, a summary and a few details. Loading the whole article to count words sends the most expensive field to the wrong screen.\n\n## A different projection\n\nCompute reading time when saving. Select summaries on the home page. Read one extra row to decide whether to show the next page.",
  ],
  [
    "search-order",
    "What comes first in a search?",
    "On the difference between a recent answer and a relevant one.",
    ["search", "postgres"],
    "A title match should generally outrank a passing mention in a footnote. Weighted search gives us a way to express that preference.\n\nA reader sorting by date has already told us something more precise. Honor that choice, even while a search is active.",
  ],
  [
    "quiet-errors",
    "Writing a useful error message",
    "What a reader needs to hear when a page takes too long to arrive.",
    ["design", "accessibility"],
    "A missing article and an unavailable database need different messages. One might send a reader back to the index. The other needs a retry button.\n\nKeep the error close to the failed action and announce it to assistive technology. Never make a writer retype a paragraph because the network went away.",
  ],
  [
    "measure-twice",
    "The slowest five percent",
    "A field guide to reading latency numbers without losing the context behind them.",
    ["performance", "testing"],
    "Sort a hundred request times. Look at the middle, then look at the ninety-fifth observation. A typical reader and a reader at the tail can experience very different sites.\n\nRecord the dataset, concurrency and cache conditions alongside the numbers. Repeat the run before making a claim.",
  ],
];
export async function seed() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const [i, [slug, title, excerpt, tags, body]] of entries.entries()) {
      await client.query(
        `INSERT INTO posts(slug,title,excerpt,tags,body,created_at,updated_at,published_at)
     VALUES ($1,$2,$3,$4,$5,$6,$6,$6) ON CONFLICT (slug) DO NOTHING`,
        [
          slug,
          title,
          excerpt,
          tags,
          body,
          new Date(Date.UTC(2026, 9, 24 - i * 5)),
        ],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await seed();
  } finally {
    await pool.end();
  }
}
