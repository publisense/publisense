import type { QueryClient } from '@tanstack/react-query';
import {
  boardKeys,
  fetchBoards,
  fetchHomePosts,
  fetchHubs,
  fetchJustShipped,
  fetchTopPostsOn,
  fetchTrending,
  fetchWanted,
  hasSupabaseConfig,
  isLive,
  postKeys,
  summarizeCategories,
  type Board,
  type Hub,
  type PostSummary,
  type ShippedItem,
} from '../api';

export const BOOTSTRAP_SCRIPT_ID = '__PUBLISENSE_BOOTSTRAP__';
const HOME_POSTS_LIMIT = 60;
const HOME_TRENDING_LIMIT = 12;
const HOME_WANTED_LIMIT = 20;
const HOME_SHIPPED_DAYS = 90;
const HOME_SPOTLIGHT_LIMIT = 12;

export interface HomeBootstrap {
  fetchedAt: number;
  boards: Board[];
  hubs: Hub[];
  trending: Array<Board & { recent: number }>;
  homePosts: PostSummary[];
  wanted: PostSummary[];
  shipped: ShippedItem[];
  spotlight: { boardIds: string[]; posts: PostSummary[] } | null;
}

/**
 * Fetch the public homepage dataset at build time (anon key only, public tables).
 * Returns null when Supabase is unconfigured or unreachable so builds never fail.
 */
export async function fetchHomeBootstrap(timeoutMs = 8000): Promise<HomeBootstrap | null> {
  if (!hasSupabaseConfig) return null;

  const task = (async (): Promise<HomeBootstrap> => {
    const now = new Date();
    const [boards, hubs, homePosts, wanted, shipped] = await Promise.all([
      fetchBoards(),
      fetchHubs(),
      fetchHomePosts(HOME_POSTS_LIMIT, null),
      fetchWanted(HOME_WANTED_LIMIT, null),
      fetchJustShipped(HOME_SHIPPED_DAYS, now),
    ]);

    const liveBoards = boards.filter(isLive);
    const topCategory = summarizeCategories(liveBoards, { order: 'size' })[0];

    const [trending, spotlightPosts] = await Promise.all([
      liveBoards.length > 0 ? fetchTrending(liveBoards, HOME_TRENDING_LIMIT, now) : Promise.resolve([]),
      topCategory && topCategory.boardIds.length > 0
        ? fetchTopPostsOn(topCategory.boardIds, HOME_SPOTLIGHT_LIMIT)
        : Promise.resolve([]),
    ]);

    return {
      fetchedAt: now.getTime(),
      boards,
      hubs,
      trending,
      homePosts,
      wanted,
      shipped,
      spotlight: topCategory ? { boardIds: topCategory.boardIds, posts: spotlightPosts } : null,
    };
  })();

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Pre-populate TanStack Query so SSR and initial client render paint real data with zero skeleton flash. */
export function seedHomeQueryCache(client: QueryClient, data: HomeBootstrap): void {
  const opts = { updatedAt: data.fetchedAt };
  client.setQueryData(boardKeys.boards, data.boards, opts);
  client.setQueryData(boardKeys.hubs, data.hubs, opts);
  client.setQueryData([...boardKeys.trending, HOME_TRENDING_LIMIT], data.trending, opts);
  client.setQueryData(postKeys.home(HOME_POSTS_LIMIT, null), data.homePosts, opts);
  client.setQueryData([...boardKeys.wanted, 'anon'], data.wanted, opts);
  client.setQueryData(postKeys.shipped(HOME_SHIPPED_DAYS), data.shipped, opts);
  if (data.spotlight && data.spotlight.boardIds.length > 0) {
    client.setQueryData(postKeys.topOn(data.spotlight.boardIds, HOME_SPOTLIGHT_LIMIT), data.spotlight.posts, opts);
  }
}

/** Escape characters that could terminate a <script> tag or HTML comment. */
export function serializeHomeBootstrap(data: HomeBootstrap): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function isHomeBootstrap(value: unknown): value is HomeBootstrap {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.fetchedAt === 'number' &&
    Array.isArray(v.boards) &&
    Array.isArray(v.hubs) &&
    Array.isArray(v.trending) &&
    Array.isArray(v.homePosts) &&
    Array.isArray(v.wanted) &&
    Array.isArray(v.shipped)
  );
}

/** Read the prerendered bootstrap payload from the DOM once, before React mounts. */
export function readHomeBootstrap(doc: Document | undefined = typeof document === 'undefined' ? undefined : document): HomeBootstrap | null {
  const el = doc?.getElementById(BOOTSTRAP_SCRIPT_ID);
  const raw = el?.textContent;
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isHomeBootstrap(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
