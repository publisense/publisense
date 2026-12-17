import { describe, expect, it } from 'vitest';
import type { ShippedItem } from '../api/posts';
import {
  boardStats,
  companyHubs,
  EDITORS_PICK,
  eyebrowLabel,
  highlightParts,
  newestBoards,
  pickJustShipped,
  popularBoards,
  rankNewPosts,
  rankTrendingPosts,
  rankTrendingProducts,
  rankWantedPosts,
  topPostTabs,
} from '../home/homeData';
import { compactCount, summarizeCategories } from '../api/boards';
import { CURSOR, FIGJAM, FIGMA, FIGMA_HUB, makeBoard, makeSummary, SUPABASE } from './boardFixtures';

const NOW = new Date('2026-12-17T12:00:00Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86400_000).toISOString();

describe('hero eyebrow', () => {
  it('hides below the threshold and rounds down to the ten above it', () => {
    expect(eyebrowLabel(59)).toBeNull();
    expect(eyebrowLabel(99)).toBeNull();
    expect(eyebrowLabel(100)).toBe('Now with 100+ product boards');
    expect(eyebrowLabel(176)).toBe('Now with 170+ product boards');
    expect(eyebrowLabel(2431)).toBe('Now with 2,430+ product boards');
  });
});

describe('popular boards and highlighting', () => {
  it('ranks by followers then posts and skips boards nobody uses yet', () => {
    const quiet = makeBoard({ id: 'q', name: 'Quiet', post_count: 0, follower_count: 0 });
    expect(popularBoards([FIGMA, quiet, CURSOR, SUPABASE]).map((b) => b.name)).toEqual(['Cursor', 'Supabase', 'Figma']);
  });

  it('bolds the first match, falling back to the first matching word', () => {
    expect(highlightParts('Claude Code', 'code')).toEqual([
      { text: 'Claude ', match: false },
      { text: 'Code', match: true },
    ]);
    expect(highlightParts('Dark mode for the editor', 'editor dark')).toEqual([
      { text: 'Dark mode for the ', match: false },
      { text: 'editor', match: true },
    ]);
    expect(highlightParts('Figma', 'zzz')).toEqual([{ text: 'Figma', match: false }]);
  });
});

describe('trending products', () => {
  const boards = [CURSOR, SUPABASE, FIGMA, FIGJAM];

  it('ranks by post count when nothing was posted this week and does not say "this week"', () => {
    const r = rankTrendingProducts(boards, []);
    expect(r.thisWeek).toBe(false);
    expect(r.boards.map((b) => b.name)).toEqual(['Cursor', 'Supabase', 'Figma', 'FigJam']);
  });

  it('puts boards with new posts first and then says "this week"', () => {
    const r = rankTrendingProducts(boards, [{ id: FIGJAM.id, recent: 3 }]);
    expect(r.thisWeek).toBe(true);
    expect(r.boards[0]?.name).toBe('FigJam');
  });

  it('hides with fewer than four boards that have posts', () => {
    const empty = makeBoard({ id: 'e', name: 'Empty', post_count: 0, follower_count: 9 });
    expect(rankTrendingProducts([CURSOR, SUPABASE, FIGMA, empty], []).boards).toEqual([]);
  });

  it('prints only non-zero stats', () => {
    expect(boardStats({ post_count: 92, follower_count: 0 }, compactCount)).toBe('92 posts');
    expect(boardStats({ post_count: 1, follower_count: 4100 }, compactCount)).toBe('1 post · 4.1k followers');
    expect(boardStats({ post_count: 0, follower_count: 0 }, compactCount)).toBe('');
  });
});

describe('top posts', () => {
  const a1 = makeSummary({ id: 'a1', board_id: 'A', created_at: daysAgo(1) });
  const a2 = makeSummary({ id: 'a2', board_id: 'A', created_at: daysAgo(2) });
  const a3 = makeSummary({ id: 'a3', board_id: 'A', created_at: daysAgo(3) });
  const b1 = makeSummary({ id: 'b1', board_id: 'B', created_at: daysAgo(4) });

  it('with no votes or replies, Trending falls back to newest spread across products', () => {
    const posts = [a1, a2, a3, b1].map((p) => ({ ...p, vote_count: 0, reply_count: 0 }));
    expect(rankTrendingPosts(posts, NOW, 3).map((p) => p.id)).toEqual(['a1', 'b1', 'a2']);
    expect(rankNewPosts(posts, 3).map((p) => p.id)).toEqual(['a1', 'a2', 'a3']);
  });

  it('with no votes or replies, the most replied post leads Trending', () => {
    const posts = [a1, { ...a2, reply_count: 4 }, a3].map((p) => ({ ...p, vote_count: 0 }));
    expect(rankTrendingPosts(posts, NOW, 3)[0]?.id).toBe('a2');
  });

  it('ranks recent engagement first and ignores old engagement', () => {
    const old = makeSummary({ id: 'old', board_id: 'C', vote_count: 50, created_at: daysAgo(40) });
    const hot = makeSummary({ id: 'hot', board_id: 'D', vote_count: 3, created_at: daysAgo(2) });
    const quiet = makeSummary({ id: 'quiet', board_id: 'E', vote_count: 0, reply_count: 0, created_at: daysAgo(0) });
    expect(rankTrendingPosts([quiet, old, hot], NOW, 3).map((p) => p.id)).toEqual(['hot', 'old', 'quiet']);
  });

  it('Most wanted lists only upvoted posts', () => {
    expect(rankWantedPosts([makeSummary({ vote_count: 0 })])).toEqual([]);
    const v = makeSummary({ id: 'v', vote_count: 2 });
    expect(rankWantedPosts([makeSummary({ vote_count: 0 }), v]).map((p) => p.id)).toEqual(['v']);
  });

  it('shows only the tabs that differ and have content', () => {
    expect(topPostTabs({ trending: [], new: [], wanted: [] })).toEqual([]);
    expect(topPostTabs({ trending: [a1, a2], new: [a1, a2], wanted: [] })).toEqual(['new']);
    expect(topPostTabs({ trending: [a2, a1], new: [a1, a2], wanted: [] })).toEqual(['trending', 'new']);
    expect(topPostTabs({ trending: [a2, a1], new: [a1, a2], wanted: [a1] })).toEqual(['trending', 'new', 'wanted']);
  });
});

describe('rail, shipped, categories and companies', () => {
  it('lists the newest live boards first', () => {
    const fresh = makeBoard({ id: 'f', name: 'Fresh', created_at: daysAgo(0) });
    const pending = makeBoard({ id: 'p', name: 'Pending', created_at: daysAgo(0), status: 'pending' });
    expect(newestBoards([CURSOR, pending, fresh], 2).map((b) => b.name)).toEqual(['Fresh', 'Cursor']);
  });

  it('has no Editor’s pick until one is configured', () => {
    expect(EDITORS_PICK).toBeNull();
  });

  it('shows shipped posts from 30 days, widens to 90, and hides past that', () => {
    const item = (id: string, d: number): ShippedItem => ({ post: makeSummary({ id, status: 'shipped' }), shipped_at: daysAgo(d), note: null });
    expect(pickJustShipped([], NOW)).toBeNull();
    expect(pickJustShipped([item('old', 120)], NOW)).toBeNull();
    const wide = pickJustShipped([item('mid', 60)], NOW);
    expect(wide?.days).toBe(90);
    expect(wide?.items.map((i) => i.post.id)).toEqual(['mid']);
    const r = pickJustShipped([item('new', 3), item('mid', 60)], NOW);
    expect(r?.days).toBe(30);
    expect(r?.items.map((i) => i.post.id)).toEqual(['new']);
  });

  it('counts live boards per category, biggest first, and leaves empty ones out', () => {
    const tiles = summarizeCategories([CURSOR, SUPABASE, FIGMA, FIGJAM, makeBoard({ id: 'x', category: 'travel', status: 'pending' })], { order: 'size' });
    expect(tiles.map((t) => [t.category, t.count])).toEqual([
      ['design', 2],
      ['code', 1],
      ['dev', 1],
    ]);
    expect(tiles[0]?.top.map((b) => b.name)).toEqual(['Figma', 'FigJam']);
  });

  it('keeps only companies with two or more live products', () => {
    expect(companyHubs([FIGMA_HUB]).map((h) => h.name)).toEqual(['Figma']);
    expect(companyHubs([{ ...FIGMA_HUB, boards: [FIGMA] }])).toEqual([]);
    expect(companyHubs([{ ...FIGMA_HUB, boards: [FIGMA, { ...FIGJAM, status: 'pending' }] }])).toEqual([]);
  });
});
