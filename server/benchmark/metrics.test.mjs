import { test } from "node:test";
import assert from "node:assert/strict";
import { percentiles, checkTargets } from "./metrics.mjs";

test("nearest-rank latencies use all observations and preserve their order", () => {
  const samples = Array.from({ length: 20 }, (_, i) => 20 - i);
  assert.deepEqual(percentiles(samples), { p50: 10, p95: 19 });
  assert.equal(samples[0], 20);
});

test("every round must persist 12 distinct slugs with no failed response", () => {
  const round = { statuses: { 201: 12 }, distinctSlugs: 12 };
  const result = {
    rounds: [round, round, round],
    feed: { bytes: 99999, items: 12, rows: 13 },
    related: { items: 3, rows: 3 },
  };
  checkTargets(result);
  assert.throws(() =>
    checkTargets({ ...result, feed: { ...result.feed, rows: 1000 } }),
  );
  assert.throws(() =>
    checkTargets({
      ...result,
      rounds: [round, round, { ...round, statuses: { 201: 11, 500: 1 } }],
    }),
  );
  assert.throws(() =>
    checkTargets({
      ...result,
      rounds: [round, round, { ...round, distinctSlugs: 11 }],
    }),
  );
  assert.throws(() =>
    checkTargets({ ...result, feed: { bytes: 100000, items: 12, rows: 13 } }),
  );
  assert.throws(() =>
    checkTargets({ ...result, related: { items: 3, rows: 999 } }),
  );
});
