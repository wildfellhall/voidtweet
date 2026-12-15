import { test } from 'node:test';
import assert from 'node:assert/strict';
import { characterCount, createThought, DAY, engagementFor, formatCount, getExportableThoughts, getThoughts, hasReturned, seedThoughts } from './journal.ts';

test('a thought stays in the void until its scheduled return, including the exact boundary', () => {
  const now = 1_800_000_000_000;
  const thought = createThought('A note to my future self.', 'Hopeful', 60_000, now);
  assert.equal(hasReturned(thought, now + 59_999), false);
  assert.equal(getThoughts([thought], 'returned', now + 59_999).length, 0);
  assert.equal(getThoughts([thought], 'pending', now + 59_999).length, 1);
  assert.equal(hasReturned(thought, now + 60_000), true);
  assert.equal(getThoughts([thought], 'returned', now + 60_000).length, 1);
  assert.equal(getThoughts([thought], 'pending', now + 60_000).length, 0);
});
test('every visible collection and export excludes posts until their return time', () => {
  const now = Date.now();
  const thought = { ...createThought('Keep this.', 'Grateful', DAY, now), saved: true, reflections: [{ text: 'A private reflection.', createdAt: now }] };
  for (const view of ['returned', 'journal', 'saved'] as const) {
    assert.equal(getThoughts([thought], view, now + DAY - 1).length, 0);
    assert.equal(getThoughts([thought], view, now + DAY).length, 1);
  }
  assert.equal(getExportableThoughts([thought], now + DAY - 1).length, 0);
  assert.equal(getExportableThoughts([thought], now + DAY).length, 1);
  const rescheduled = { ...thought, returnsAt: now + 8 * DAY };
  assert.equal(getThoughts([rescheduled], 'saved', now + DAY).length, 0);
  assert.equal(getExportableThoughts([rescheduled], now + DAY).length, 0);
});
test('surprise return times are within one to thirty days', () => {
  const now = Date.now();
  for (let i = 0; i < 100; i++) {
    const thought = createThought('Surprise me.', 'Reflective', -1, now);
    assert.ok(thought.returnsAt >= now + DAY && thought.returnsAt <= now + 30 * DAY);
  }
});
test('draft validation rejects empty and oversized thoughts', () => {
  assert.throws(() => createThought('   ', 'Just a thought', DAY));
  assert.throws(() => createThought('x'.repeat(501), 'Just a thought', DAY));
  assert.equal(createThought('  hello  ', 'Just a thought', DAY).text, 'hello');
});
test('sample thoughts are explicitly marked and sort by the appropriate clock', () => {
  const now = Date.now();
  const thoughts = seedThoughts(now);
  assert.ok(thoughts.every(t => t.example));
  const returned = getThoughts(thoughts, 'returned', now);
  const pending = getThoughts(thoughts, 'pending', now);
  assert.equal(returned.length, 5);
  assert.equal(pending.length, 3);
  assert.ok(returned.every((t, i) => i === 0 || returned[i - 1].returnsAt >= t.returnsAt));
  assert.ok(pending.every((t, i) => i === 0 || pending[i - 1].returnsAt <= t.returnsAt));
});


test('emoji sequences count as single visible characters without splitting them', () => {
  assert.equal(characterCount('👩🏽‍💻❤️🇺🇸'), 3);
  assert.equal(createThought('🌙'.repeat(500), 'Reflective', DAY).text, '🌙'.repeat(500));
  assert.throws(() => createThought('🌙'.repeat(501), 'Reflective', DAY));
});
test('image-only posts are valid, and attachment types and limits are enforced', () => {
  const image = { id: 'image-1', name: 'photo.png', alt: 'A garden', width: 600, height: 400, type: 'image/png' };
  const thought = createThought('', 'Just a thought', DAY, Date.now(), [image]);
  assert.deepEqual(thought.images, [image]);
  assert.throws(() => createThought('', 'Just a thought', DAY, Date.now(), Array(5).fill(image)));
  assert.throws(() => createThought('', 'Just a thought', DAY, Date.now(), [{ ...image, type: 'image/svg+xml' }]));
  assert.equal(getExportableThoughts([thought], thought.returnsAt - 1).length, 0);
  assert.deepEqual(getExportableThoughts([thought], thought.returnsAt)[0].images, [image]);
});
test('simulated metrics stay stable across serialization and react to local actions', () => {
  const thought = createThought('A post', 'Just a thought', DAY);
  const counts = engagementFor(thought);
  assert.deepEqual(engagementFor(JSON.parse(JSON.stringify(thought))), counts);
  const reacted = engagementFor({ ...thought, liked: true, reposted: true, saved: true, reflections: [{ text: 'A reply', createdAt: Date.now() }] });
  assert.equal(reacted.views, counts.views);
  for (const key of ['likes', 'reposts', 'replies', 'bookmarks'] as const) assert.equal(reacted[key], counts[key] + 1);
  assert.notDeepEqual(engagementFor({ ...thought, returnsAt: thought.returnsAt + DAY }), counts);
});
test('engagement varies between posts with plausible relative magnitudes', () => {
  const posts = Array.from({ length: 100 }, () => createThought('A post', 'Reflective', DAY));
  const metrics = posts.map(engagementFor);
  assert.ok(new Set(metrics.map(m => m.views)).size > 90);
  for (const m of metrics) {
    assert.ok(m.views > m.likes && m.likes >= m.reposts && m.likes >= m.replies);
    assert.ok(Object.values(m).every(n => Number.isSafeInteger(n) && n >= 0));
  }
  assert.equal(formatCount(42), '42');
  assert.equal(formatCount(1250), '1.3K');
  assert.equal(formatCount(1200000), '1.2M');
});
