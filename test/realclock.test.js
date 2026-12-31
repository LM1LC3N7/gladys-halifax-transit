// -----------------------------------------------------------------------------
// Real clock: the poll schedule lets a read through once per interval, never
// faster, whatever the number of ticks the core sends (measured on the real
// monotonic clock, intervals scaled down, wide margins).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearPollSchedule, dueForRead } from '../src/devices/pollSchedule.js';

test('ticks every 10 ms, an interval of 200 ms: reads 200 ms apart, never closer', async (t) => {
  clearPollSchedule();
  t.after(() => clearPollSchedule());
  const reads = [];
  const deadline = performance.now() + 15_000;
  // Bounded: stops at 6 reads or 15 s, whichever comes first.
  while (reads.length < 6 && performance.now() < deadline) {
    // One reading of the clock for both: a gap of exactly 180 ms is allowed.
    const now = performance.now();
    if (dueForRead('stop:8331', 200, now)) reads.push(now);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(reads.length, 6, `only ${reads.length} reads in 15 s`);
  const gaps = reads.slice(1).map((at, i) => at - reads[i]);
  for (const gap of gaps) {
    // 0.9 of the interval (at most 5 s) is the tolerance of the schedule; late under load is
    // fine, early never.
    assert.ok(gap >= 180, `gap ${Math.round(gap)} ms`);
    assert.ok(gap <= 2_500, `gap ${Math.round(gap)} ms`);
  }
});
