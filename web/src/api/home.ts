import { getSupabase } from './supabase';
import { isPostId, type PostSummary } from './posts';

/*
 * Reads for the signed-out Home (the approved homepage mockup, Dec 2026).
 *
 * Everything here is a public read that RLS already allows signed out: live posts on
 * live boards, the status timeline (Shipped moves) and official replies. Ranking and
 * the empty-state rules live in home/homeData.ts as pure functions, so they are tested
 * without a network. Lists of posts are keyed under ['posts', …] so an upvote patches
 * them through patchPost like every other post list.
 */

const BOARD = 'id, slug, name, color, logo_path, status';
const LIVE_SUMMARY = `id, board_id, title, type, status, vote_count, reply_count, created_at, board:board!board_id!inner(${BOARD})`;

/** A shipped post with when it shipped and the team's latest note on it. */
export interface ShippedItem {
  post: PostSummary;
  shipped_at: string;
  /** The latest top-level official reply, quoted as the team note; null when the team said nothing. */
  note: string | null;
}

/** The newest live posts on live boards (Top posts: Trending and New are ranked from these). */
export async function fetchHomePosts(limit = 60): Promise<PostSummary[]> {
  const { data, error } = await getSupabase()
    .from('post')
    .select(LIVE_SUMMARY)
    .eq('board.status', 'live')
    .is('hidden_at', null)
    .neq('status', 'merged')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as PostSummary[];
}

/**
 * Posts that moved to Shipped within `days`, newest move first, with the team's note.
 * Reads status_event (the timeline the board changelog already uses), then the posts,
 * then their latest official replies.
 */
export async function fetchJustShipped(days = 90, now: Date = new Date()): Promise<ShippedItem[]> {
  const sb = getSupabase();
  const since = new Date(now.getTime() - days * 86400_000).toISOString();
  const ev = await sb.from('status_event').select('post_id, at').eq('to', 'shipped').gte('at', since).order('at', { ascending: false }).limit(60);
  if (ev.error) throw ev.error;
  const shippedAt = new Map<string, string>();
  for (const e of (ev.data ?? []) as Array<{ post_id: string; at: string }>) {
    if (!shippedAt.has(e.post_id)) shippedAt.set(e.post_id, e.at);
  }
  const ids = [...shippedAt.keys()];
  if (ids.length === 0) return [];
  const [posts, notes] = await Promise.all([
    sb.from('post').select(LIVE_SUMMARY).eq('board.status', 'live').eq('status', 'shipped').is('hidden_at', null).in('id', ids),
    sb
      .from('reply')
      .select('post_id, body, created_at')
      .eq('is_official', true)
      .is('parent_id', null)
      .is('hidden_at', null)
      .in('post_id', ids)
      .order('created_at', { ascending: false }),
  ]);
  if (posts.error) throw posts.error;
  if (notes.error) throw notes.error;
  const note = new Map<string, string>();
  for (const r of (notes.data ?? []) as Array<{ post_id: string; body: string }>) {
    if (!note.has(r.post_id)) note.set(r.post_id, r.body);
  }
  return ((posts.data ?? []) as unknown as PostSummary[])
    .map((post) => ({ post, shipped_at: shippedAt.get(post.id) ?? post.created_at, note: note.get(post.id) ?? null }))
    .sort((a, b) => (a.shipped_at < b.shipped_at ? 1 : a.shipped_at > b.shipped_at ? -1 : 0));
}

/** The top live posts on a set of boards (Category spotlight): most upvoted, then most replied, then newest. */
export async function fetchTopPostsOn(boardIds: string[], limit = 3): Promise<PostSummary[]> {
  if (boardIds.length === 0) return [];
  const { data, error } = await getSupabase()
    .from('post')
    .select(LIVE_SUMMARY)
    .eq('board.status', 'live')
    .in('board_id', boardIds)
    .is('hidden_at', null)
    .neq('status', 'merged')
    .order('vote_count', { ascending: false })
    .order('reply_count', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as PostSummary[];
}

/** One live post as a summary (the Editor's pick), or null when it is gone, hidden or merged. */
export async function fetchPostSummary(id: string): Promise<PostSummary | null> {
  if (!isPostId(id)) return null;
  const { data, error } = await getSupabase()
    .from('post')
    .select(LIVE_SUMMARY)
    .eq('board.status', 'live')
    .eq('id', id)
    .is('hidden_at', null)
    .neq('status', 'merged')
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as PostSummary | null) ?? null;
}
