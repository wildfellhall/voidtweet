export type Mood = 'Reflective' | 'Grateful' | 'Hopeful' | 'A little heavy' | 'Just a thought';
export interface AttachedImage {
  id: string;
  name: string;
  alt: string;
  width: number;
  height: number;
  type: string;
}
export interface Thought {
  id: string;
  text: string;
  createdAt: number;
  returnsAt: number;
  saved: boolean;
  mood: Mood;
  reflections: { text: string; createdAt: number }[];
  example?: boolean;
  images?: AttachedImage[];
  liked?: boolean;
  reposted?: boolean;
}
export const DAY = 86_400_000;
export const STORAGE_KEY = 'voidtweet.journal.v1';
export const delays = [
  { label: '1 minute', value: 60_000 },
  { label: 'Tomorrow', value: DAY },
  { label: '3 days', value: DAY * 3 },
  { label: '1 week', value: DAY * 7 },
  { label: '1 month', value: DAY * 30 },
  { label: 'Random (1–30 days)', value: -1 },
];
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
export function characterCount(text: string) { return Array.from(segmenter.segment(text)).length; }

export function createThought(text: string, mood: Mood, delay: number, now = Date.now(), images: AttachedImage[] = []): Thought {
  const clean = text.trim();
  if ((!clean && images.length === 0) || characterCount(clean) > 500) throw new Error('Add text or an image, with up to 500 characters.');
  if (images.length > 4 || !images.every(validImage)) throw new Error('Add up to four images.');
  const duration = delay === -1 ? DAY * (1 + Math.floor(Math.random() * 30)) : delay;
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('Choose a time in the future.');
  return { id: crypto.randomUUID(), text: clean, mood, createdAt: now, returnsAt: now + duration, saved: false, reflections: [], ...(images.length ? { images } : {}) };
}

// Seeded random counts belong to a particular return, so they never jump on rerender or reload.
// These are atmosphere for a private journal, not real people or network activity.
export function engagementFor(thought: Thought) {
  let seed = 2166136261;
  for (const char of `${thought.id}:${thought.returnsAt}`) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  const random = () => {
    seed += 0x6d2b79f5;
    let n = Math.imul(seed ^ seed >>> 15, 1 | seed);
    n ^= n + Math.imul(n ^ n >>> 7, 61 | n);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
  const scale = random();
  const views = Math.round(scale < .55 ? 180 + random() * 3500 : scale < .92 ? 4000 + random() * 75000 : 90000 + random() * 910000);
  const likes = Math.max(1, Math.round(views * (.012 + random() * .075)));
  const replies = Math.round(likes * random() * .09);
  const reposts = Math.round(likes * (.015 + random() * .2));
  const bookmarks = Math.round(likes * random() * .18);
  return { views, likes: likes + Number(!!thought.liked), replies: replies + thought.reflections.length, reposts: reposts + Number(!!thought.reposted), bookmarks: bookmarks + Number(thought.saved) };
}

const compactNumber = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
export function formatCount(value: number) { return value < 1000 ? String(value) : compactNumber.format(value); }

export function validImage(value: unknown): value is AttachedImage {
  if (!value || typeof value !== 'object') return false;
  const image = value as AttachedImage;
  return typeof image.id === 'string' && typeof image.name === 'string' && typeof image.alt === 'string' &&
    Number.isFinite(image.width) && image.width > 0 && Number.isFinite(image.height) && image.height > 0 &&
    ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(image.type);
}
export function hasReturned(thought: Thought, now = Date.now()) { return thought.returnsAt <= now; }
export function getThoughts(thoughts: Thought[], filter: 'returned' | 'pending' | 'journal' | 'saved', now = Date.now()) {
  return thoughts.filter(t => filter === 'pending' ? !hasReturned(t, now) : hasReturned(t, now) && (filter !== 'saved' || t.saved))
    .sort((a, b) => filter === 'pending' ? a.returnsAt - b.returnsAt : filter === 'returned' ? b.returnsAt - a.returnsAt : b.createdAt - a.createdAt);
}
export function getExportableThoughts(thoughts: Thought[], now = Date.now()) {
  return getThoughts(thoughts, 'journal', now).filter(t => !t.example);
}
export function timeAgo(time: number, now = Date.now()) {
  const days = Math.floor((now - time) / DAY);
  if (days >= 30) return `${Math.floor(days / 30)} month${Math.floor(days / 30) === 1 ? '' : 's'} ago`;
  if (days > 0) return `${days} day${days === 1 ? '' : 's'} ago`;
  const hours = Math.floor((now - time) / 3_600_000);
  if (hours > 0) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const mins = Math.floor((now - time) / 60_000);
  return mins > 0 ? `${mins} minute${mins === 1 ? '' : 's'} ago` : 'just now';
}
export function returnLabel(time: number, now = Date.now()) {
  const remaining = time - now;
  if (remaining <= 0) return 'Ready to revisit';
  if (remaining < 60_000) return 'In less than a minute';
  if (remaining < 3_600_000) return `In ${Math.ceil(remaining / 60_000)} min`;
  if (remaining < DAY) return `In ${Math.ceil(remaining / 3_600_000)} hours`;
  if (remaining < DAY * 2) return 'Tomorrow';
  return `In ${Math.ceil(remaining / DAY)} days`;
}
export function seedThoughts(now = Date.now()): Thought[] {
  const entry = (id: string, text: string, age: number, returning: number, mood: Mood, saved = false): Thought => ({ id, text, createdAt: now - DAY * age, returnsAt: now + returning, mood, saved, reflections: [], example: true });
  return [
    entry('example-1', 'Spent two hours trying to fix something that worked after a restart.', 7, -60_000, 'Reflective'),
    entry('example-2', 'Need to stop opening the same three apps whenever I have a spare minute.', 14, -3_600_000, 'Reflective', true),
    entry('example-3', 'Book idea: a city where everyone can hear one other person’s thoughts, but nobody knows whose.', 30, -7_200_000, 'Hopeful'),
    entry('example-4', 'Made that pasta again. More lemon next time.', 3, -10_800_000, 'Grateful'),
    entry('example-5', 'Finally finished the draft. Going to leave it alone for a few days before reading it again.', 10, -14_400_000, 'Reflective'),
    entry('example-6', 'Ask Sam about that book they mentioned.', 6, DAY * .6, 'Just a thought'),
    entry('example-7', 'I think the project needs fewer features, not more.', 4, DAY * 3, 'Reflective'),
    entry('example-8', 'Would like to take the train somewhere this weekend.', 2, DAY * 5, 'Hopeful'),
  ];
}
function validThought(value: unknown): value is Thought {
  if (!value || typeof value !== 'object') return false;
  const t = value as Thought;
  return typeof t.id === 'string' && typeof t.text === 'string' && typeof t.createdAt === 'number' && Number.isFinite(t.createdAt) && typeof t.returnsAt === 'number' && Number.isFinite(t.returnsAt) && typeof t.saved === 'boolean' && typeof t.mood === 'string' && Array.isArray(t.reflections) && t.reflections.every(r => typeof r.text === 'string' && typeof r.createdAt === 'number') &&
    (t.images === undefined || (Array.isArray(t.images) && t.images.length <= 4 && t.images.every(validImage))) &&
    (t.liked === undefined || typeof t.liked === 'boolean') && (t.reposted === undefined || typeof t.reposted === 'boolean');
}
export function readThoughts(): Thought[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return seedThoughts();
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every(validThought)) {
      const examples = new Map(seedThoughts().map(t => [t.id, t]));
      return parsed.map(t => {
        const updated = t.example && t.reflections.length === 0 ? examples.get(t.id) : undefined;
        return updated ? { ...t, text: updated.text, mood: updated.mood } : t;
      });
    }
    throw new Error('The saved journal could not be read.');
  } catch {
    throw new Error('Your journal could not be loaded. Your saved data has not been changed.');
  }
}
