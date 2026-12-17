import { CATEGORIES, diversifyByBoard, isLive, isProductFamily, type Board, type BoardCategory, type Hub, type PostSummary, type ShippedItem } from '../api';

/*
 * Ranking and empty-state rules for the signed-out Home (approved mockup, Dec 2026).
 *
 * The mockup shows a busy platform. Production is young (a few hundred posts, few
 * votes yet), so every section here decides from real data whether it has anything
 * honest to show, and hides when it does not. No number on the page is invented:
 * counts come from boards and posts as they are, and zero counts are left out.
 */

const DAY = 86400_000;

// ------------------------------------------------------------------ hero

/** Show the live board count in the hero eyebrow only once it is worth saying. */
export const EYEBROW_MIN_BOARDS = 100;

/** "Now with 170+ product boards", rounded down to the ten; null below the threshold (the eyebrow hides). */
export function eyebrowLabel(liveBoards: number, min = EYEBROW_MIN_BOARDS): string | null {
  if (!Number.isFinite(liveBoards) || liveBoards < min) return null;
  const floor = Math.floor(liveBoards / 10) * 10;
  return `Now with ${floor.toLocaleString('en-US')}+ product boards`;
}

/** Boards people already know: most followed, then most posted on. Hero chips and the search's Popular list. */
export function popularBoards(boards: Board[], limit = 7): Board[] {
  return boards
    .filter((b) => isLive(b) && (b.follower_count > 0 || b.post_count > 0))
    .slice()
    .sort((a, b) => b.follower_count - a.follower_count || b.post_count - a.post_count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** Split `text` around the first case-insensitive match of the query (or, failing that, its first matching word). */
export function highlightParts(text: string, q: string): Array<{ text: string; match: boolean }> {
  const term = q.trim();
  if (!term) return [{ text, match: false }];
  const lower = text.toLowerCase();
  let at = lower.indexOf(term.toLowerCase());
  let len = term.length;
  if (at < 0) {
    for (const w of term.split(/\s+/).filter((x) => x.length > 0)) {
      const i = lower.indexOf(w.toLowerCase());
      if (i >= 0) {
        at = i;
        len = w.length;
        break;
      }
    }
  }
  if (at < 0) return [{ text, match: false }];
  return [
    { text: text.slice(0, at), match: false },
    { text: text.slice(at, at + len), match: true },
    { text: text.slice(at + len), match: false },
  ].filter((p) => p.text.length > 0);
}

// ------------------------------------------------------------------ trending products

/** Below this many boards the scroller reads as empty, so the section hides. */
export const TRENDING_MIN_BOARDS = 4;

export interface TrendingProducts {
  /** True when at least one board had posts in the last 7 days; the title says "this week" only then. */
  thisWeek: boolean;
  boards: Board[];
}

/**
 * Boards by new posts in the last 7 days, then by post count (votes are not a signal
 * yet). A board with no posts at all is left out. Fewer than four boards: hidden.
 */
export function rankTrendingProducts(boards: Board[], recent: Array<{ id: string; recent: number }>, limit = 10): TrendingProducts {
  const r = new Map(recent.map((b) => [b.id, b.recent] as const));
  const ranked = boards
    .filter((b) => isLive(b) && (b.post_count > 0 || (r.get(b.id) ?? 0) > 0))
    .slice()
    .sort(
      (a, b) =>
        (r.get(b.id) ?? 0) - (r.get(a.id) ?? 0) ||
        b.post_count - a.post_count ||
        b.follower_count - a.follower_count ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit);
  if (ranked.length < TRENDING_MIN_BOARDS) return { thisWeek: false, boards: [] };
  return { thisWeek: ranked.some((b) => (r.get(b.id) ?? 0) > 0), boards: ranked };
}

/** "92 posts · 4.1k followers": each part only above zero. */
export function boardStats(b: Pick<Board, 'post_count' | 'follower_count'>, compact: (n: number) => string): string {
  const parts: string[] = [];
  if (b.post_count > 0) parts.push(`${compact(b.post_count)} ${b.post_count === 1 ? 'post' : 'posts'}`);
  if (b.follower_count > 0) parts.push(`${compact(b.follower_count)} ${b.follower_count === 1 ? 'follower' : 'followers'}`);
  return parts.join(' · ');
}

// ------------------------------------------------------------------ top posts

export type TopTab = 'trending' | 'new' | 'wanted';

export const TOP_POSTS_LIMIT = 6;
/** Engagement older than this does not count towards Trending. */
export const TRENDING_WINDOW_DAYS = 14;

const engagement = (p: Pick<PostSummary, 'vote_count' | 'reply_count'>) => p.vote_count + 2 * p.reply_count;

/**
 * Trending: recent posts with the most votes and replies. While nothing has any
 * engagement yet (no votes, no replies), it falls back to the most replied and then
 * the newest, spread across products so one busy board does not fill the list.
 */
export function rankTrendingPosts(posts: PostSummary[], now: Date = new Date(), limit = TOP_POSTS_LIMIT): PostSummary[] {
  const since = now.getTime() - TRENDING_WINDOW_DAYS * DAY;
  const byNew = (a: PostSummary, b: PostSummary) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0);
  const hot = posts
    .filter((p) => engagement(p) > 0 && new Date(p.created_at).getTime() >= since)
    .sort((a, b) => engagement(b) - engagement(a) || byNew(a, b));
  const rest = posts.filter((p) => !hot.includes(p)).sort((a, b) => b.reply_count - a.reply_count || b.vote_count - a.vote_count || byNew(a, b));
  return diversifyByBoard([...hot, ...rest], limit);
}

export function rankNewPosts(posts: PostSummary[], limit = TOP_POSTS_LIMIT): PostSummary[] {
  return posts
    .slice()
    .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0))
    .slice(0, limit);
}

/** Most wanted: only posts somebody upvoted. With no votes anywhere the tab is left out. */
export function rankWantedPosts(posts: PostSummary[], limit = TOP_POSTS_LIMIT): PostSummary[] {
  return posts
    .filter((p) => p.vote_count > 0)
    .sort((a, b) => b.vote_count - a.vote_count || (a.created_at < b.created_at ? 1 : -1))
    .slice(0, limit);
}

/**
 * Which tabs have something to show. New is there whenever there are posts; Trending
 * appears beside it only when it would list something different from New; Most wanted
 * only once a post has votes. No posts at all: no tabs, and the section hides.
 */
export function topPostTabs(lists: Record<TopTab, PostSummary[]>): TopTab[] {
  if (lists.new.length === 0) return [];
  const same = lists.trending.length === lists.new.length && lists.trending.every((p, i) => p.id === lists.new[i]?.id);
  const tabs: TopTab[] = [];
  if (lists.trending.length > 0 && !same) tabs.push('trending');
  tabs.push('new');
  if (lists.wanted.length > 0) tabs.push('wanted');
  return tabs;
}

// ------------------------------------------------------------------ rail

/** Newest live boards for "New on Publisense". */
export function newestBoards(boards: Board[], limit = 4): Board[] {
  return boards
    .filter(isLive)
    .slice()
    .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : a.name.localeCompare(b.name)))
    .slice(0, limit);
}

/**
 * The Editor's pick (Friction of the week). Unset until someone picks a post: set the
 * post id and a one-line note here and the card appears; while it is null, or the post
 * is hidden, merged or gone, the card is left out.
 */
export const EDITORS_PICK: { postId: string; title: string; note: string } | null = null;

// ------------------------------------------------------------------ just shipped

/** Shipped within 30 days, else within 90; nothing in 90 days and the section hides. */
export const SHIPPED_WINDOWS = [30, 90] as const;

export function pickJustShipped(items: ShippedItem[], now: Date = new Date(), limit = 3): { days: number; items: ShippedItem[] } | null {
  for (const days of SHIPPED_WINDOWS) {
    const since = now.getTime() - days * DAY;
    const within = items.filter((i) => new Date(i.shipped_at).getTime() >= since);
    if (within.length > 0) return { days, items: within.slice(0, limit) };
  }
  return null;
}

// ------------------------------------------------------------------ categories

export interface CategoryTile {
  category: BoardCategory;
  label: string;
  count: number;
  /** Up to three boards to show as logos: most posted on, then most followed. */
  top: Board[];
  boardIds: string[];
}

/** Categories with at least one live board, biggest first (canonical order breaks ties). Empty categories are left out. */
export function categoryTiles(boards: Board[]): CategoryTile[] {
  const grouped = new Map<BoardCategory, Board[]>();
  for (const b of boards) {
    if (!isLive(b) || !b.category) continue;
    const list = grouped.get(b.category);
    if (list) list.push(b);
    else grouped.set(b.category, [b]);
  }
  const order = CATEGORIES.map((c) => c.value);
  const out: CategoryTile[] = [];
  for (const c of CATEGORIES) {
    if (c.value === 'all') continue;
    const list = grouped.get(c.value);
    if (!list || list.length === 0) continue;
    const top = [...list].sort((a, b) => b.post_count - a.post_count || b.follower_count - a.follower_count || a.name.localeCompare(b.name));
    out.push({ category: c.value, label: c.label, count: list.length, top: top.slice(0, 3), boardIds: list.map((b) => b.id) });
  }
  return out.sort((a, b) => b.count - a.count || order.indexOf(a.category) - order.indexOf(b.category));
}

// ------------------------------------------------------------------ companies

/** Companies with two or more live products, most products first. None: the section hides. */
export function companyHubs(hubs: Hub[], limit = 6): Hub[] {
  return hubs
    .map((h) => ({ ...h, boards: h.boards.filter(isLive) }))
    .filter((h) => (h.status ?? 'live') === 'live' && isProductFamily(h.boards.length))
    .sort((a, b) => b.boards.length - a.boards.length || b.follower_count - a.follower_count || a.name.localeCompare(b.name))
    .slice(0, limit);
}
