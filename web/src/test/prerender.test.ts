// @vitest-environment node
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { boardKeys, postKeys } from '../api';
import { seedHomeQueryCache, serializeHomeBootstrap, type HomeBootstrap } from '../home/homeBootstrap';
import { renderRoute } from '../prerender';
import { CURSOR, FIGJAM, FIGMA, FIGMA_HUB, makeBoard, makeSummary, SUPABASE } from './boardFixtures';

function sampleBootstrap(): HomeBootstrap {
  const extra = Array.from({ length: 100 }, (_, i) =>
    makeBoard({ id: `b-extra-${i}`, slug: `extra-${i}`, name: `Extra ${i}`, category: 'dev', post_count: 1, follower_count: 1 }),
  );
  const boards = [CURSOR, SUPABASE, FIGMA, FIGJAM, ...extra];
  const post = makeSummary({
    id: 'p-boot-1',
    board_id: CURSOR.id,
    title: 'Support instant prerendered snapshots </script><!--',
    vote_count: 14,
    reply_count: 2,
    board: { id: CURSOR.id, slug: CURSOR.slug, name: CURSOR.name, color: CURSOR.color, logo_path: null, status: 'live' },
  });
  return {
    fetchedAt: 1_760_000_000_000,
    boards,
    hubs: [FIGMA_HUB],
    trending: [{ ...CURSOR, recent: 5 }],
    homePosts: [post],
    wanted: [post],
    shipped: [],
    spotlight: { boardIds: boards.filter((b) => b.category === 'dev').map((b) => b.id), posts: [post] },
  };
}

describe('build-time prerendering', () => {
  it('renders crawlable HTML for / in Node', async () => {
    const html = await renderRoute('/');
    expect(html).toContain('Feature requests and bugs for the products you use.');
    expect(html).toContain('Upvote what matters, follow along, and see what teams ship.');
    expect(html).toContain('How it works');
    expect(html).toContain('Is your product here?');
    expect(html).toContain('Public feedback boards for the products you use.');
    expect(html).toContain('href="/about"');
  });

  it('renders complete populated / HTML without skeletons when live bootstrap data is provided', async () => {
    const bootstrap = sampleBootstrap();
    const html = await renderRoute('/', { bootstrap });
    expect(html).toContain('Now with 100+ product boards');
    expect(html).toContain('Popular:');
    expect(html).toContain('Trending products this week');
    expect(html).toContain('Top posts');
    expect(html).toContain('New on Publisense');
    expect(html).toContain('Browse by category');
    expect(html).toContain('Companies on Publisense');
    expect(html).toContain('Support instant prerendered snapshots');
    expect(html).not.toContain('aria-busy="true"');
  });

  it('escapes script-closing and comment sequences in serialized bootstrap JSON and seeds QueryClient with fetchedAt', () => {
    const bootstrap = sampleBootstrap();
    const serialized = serializeHomeBootstrap(bootstrap);
    expect(serialized).not.toContain('</script>');
    expect(serialized).not.toContain('<!--');
    expect(JSON.parse(serialized)).toEqual(bootstrap);

    const qc = new QueryClient();
    seedHomeQueryCache(qc, bootstrap);
    expect(qc.getQueryData(boardKeys.boards)).toEqual(bootstrap.boards);
    expect(qc.getQueryData(boardKeys.hubs)).toEqual(bootstrap.hubs);
    expect(qc.getQueryData([...boardKeys.trending, 12])).toEqual(bootstrap.trending);
    expect(qc.getQueryData(postKeys.home(60, null))).toEqual(bootstrap.homePosts);
    expect(qc.getQueryState(boardKeys.boards)?.dataUpdatedAt).toBe(bootstrap.fetchedAt);
  });

  it('renders crawlable HTML for /about in Node', async () => {
    const html = await renderRoute('/about');
    expect(html).toContain('About Publisense');
    expect(html).toContain('Share &amp; rank feedback');
    expect(html).toContain('Teams prove ownership');
    expect(html).toContain('Follow real progress');
  });
});
