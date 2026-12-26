import assert from "node:assert/strict";

export function percentiles(samples) {
  const sorted = samples.toSorted((a, b) => a - b);
  const at = (p) => Number(sorted[Math.ceil(p * sorted.length) - 1].toFixed(3));
  return { p50: at(0.5), p95: at(0.95) };
}

export function checkTargets({ rounds, feed, related }) {
  assert.ok(rounds.length >= 3);
  for (const round of rounds) {
    assert.deepEqual(round.statuses, { 201: 12 });
    assert.equal(round.distinctSlugs, 12);
  }
  assert.equal(feed.items, 12);
  assert.ok(feed.rows >= feed.items && feed.rows <= 13);
  assert.ok(feed.bytes < 100_000);
  assert.equal(related.items, 3);
  assert.equal(related.rows, 3);
}
