import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { rememberSearch } from '../api/boards';
import type { Board } from '../api/boards';
import { ClaimProvider } from '../claim/ClaimDialog';
import { LandingPage } from '../pages/LandingPage';
import { AddProductProvider } from '../products/AddProductDialog';
import { ComposerProvider } from '../shell/composer';
import { SiteFooter } from '../shell/SiteFooter';
import { CURSOR, FIGJAM, FIGMA, FIGMA_HUB, makeBoard, makeSummary, SUPABASE } from './boardFixtures';
import { renderWith } from './renderApp';

/*
 * The signed-out Home as a product directory (directory mockup v4, Dec 2026) on
 * production-like data: posts with no votes or replies, nothing shipped. Every
 * section that has nothing honest to show must stay out of the page.
 */

const boardsApi = vi.hoisted(() => ({
  fetchBoards: vi.fn(),
  fetchHubs: vi.fn(),
  fetchTrending: vi.fn(),
  fetchFollowedScopes: vi.fn(),
  searchAll: vi.fn(),
}));
const postsApi = vi.hoisted(() => ({ fetchWanted: vi.fn(), setVote: vi.fn() }));
const homeApi = vi.hoisted(() => ({
  fetchHomePosts: vi.fn(),
  fetchJustShipped: vi.fn(),
  fetchTopPostsOn: vi.fn(),
  fetchPostSummary: vi.fn(),
}));
vi.mock('../api/boards', async (importOriginal) => ({ ...(await importOriginal<typeof import('../api/boards')>()), ...boardsApi }));
vi.mock('../api/posts', async (importOriginal) => ({ ...(await importOriginal<typeof import('../api/posts')>()), ...postsApi, ...homeApi }));

function manyBoards(n: number): Board[] {
  return Array.from({ length: n }, (_, i) =>
    makeBoard({ id: `b-${i}`, slug: `board-${i}`, name: `Board ${i}`, category: 'ai', post_count: 1, follower_count: 0 }),
  );
}

function renderHome() {
  return renderWith(
    <ComposerProvider>
      <ClaimProvider>
        <AddProductProvider>
          <Routes>
            <Route
              path="/"
              element={
                <>
                  <LandingPage />
                  <SiteFooter />
                </>
              }
            />
            <Route path="/search" element={<h1>Search page</h1>} />
            <Route path="/b/:board" element={<h1>Board page</h1>} />
            <Route path="/post/:id" element={<h1>Post page</h1>} />
          </Routes>
        </AddProductProvider>
      </ClaimProvider>
    </ComposerProvider>,
    { viewer: null, path: '/' },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  boardsApi.fetchBoards.mockResolvedValue([CURSOR, SUPABASE, FIGMA, FIGJAM]);
  boardsApi.fetchHubs.mockResolvedValue([]);
  boardsApi.fetchTrending.mockResolvedValue([]);
  boardsApi.fetchFollowedScopes.mockResolvedValue(new Set());
  boardsApi.searchAll.mockResolvedValue({ boards: [], hubs: [], posts: [] });
  postsApi.fetchWanted.mockResolvedValue([]);
  homeApi.fetchHomePosts.mockResolvedValue([]);
  homeApi.fetchJustShipped.mockResolvedValue([]);
  homeApi.fetchTopPostsOn.mockResolvedValue([]);
  homeApi.fetchPostSummary.mockResolvedValue(null);
});

describe('signed-out Home: real data and empty states', () => {
  it('is a product directory: search, category chips, the headline as a hidden h1, no pitch, and no empty data section', async () => {
    boardsApi.fetchBoards.mockResolvedValue([CURSOR, SUPABASE, FIGMA]);
    renderHome();
    expect(await screen.findByRole('heading', { level: 1, name: 'Feature requests and bugs for the products you use' })).toBeTruthy();
    const chips = await screen.findByRole('navigation', { name: 'Categories' });
    expect(within(chips).getByText('All').getAttribute('aria-current')).toBe('page');
    expect(within(chips).getByRole('link', { name: 'Design' }).getAttribute('href')).toBe('/c/design');
    expect(within(chips).queryByRole('link', { name: 'Travel' })).toBeNull();
    // Fewer than four boards with posts, fewer than six per category, no posts, nothing shipped, no hubs.
    expect(screen.queryByRole('heading', { name: /Trending this week|Most active/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Design' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Latest from users' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Just shipped' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Companies' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'How it works' })).toBeNull();
    expect(screen.queryByText(/product boards/)).toBeNull();
    expect(screen.getByRole('contentinfo', { name: 'Site footer' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Legal links' })).toBeTruthy();
  });

  it('shows a category as a row of tiles once it has six live boards, with real counts and See all', async () => {
    boardsApi.fetchBoards.mockResolvedValue(manyBoards(7));
    renderHome();
    expect(await screen.findByRole('heading', { name: 'AI assistants' })).toBeTruthy();
    expect(screen.getByText('7 products · 7 posts')).toBeTruthy();
    const row = screen.getByRole('list', { name: 'AI assistants products' });
    const tiles = within(row).getAllByRole('link');
    expect(tiles).toHaveLength(7);
    expect(tiles[0]?.getAttribute('href')).toBe('/b/board-0');
    expect(tiles[0]?.textContent).toContain('1 post');
    const section = screen.getByRole('region', { name: 'AI assistants' });
    expect(within(section).getByRole('link', { name: 'See all' }).getAttribute('href')).toBe('/c/ai');
  });

  it('calls the scroller Most active, not trending, when nothing was posted this week, and hides zero followers', async () => {
    renderHome();
    expect(await screen.findByRole('heading', { name: 'Most active' })).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Trending products' });
    expect(within(list).getAllByRole('article')).toHaveLength(4);
    expect(list.textContent).toContain('92 posts · 4.1k followers');
    expect(list.textContent).not.toMatch(/\b0 followers/);
  });

  it('says this week once boards have new posts', async () => {
    boardsApi.fetchTrending.mockResolvedValue([{ ...FIGJAM, recent: 2 }]);
    renderHome();
    expect(await screen.findByRole('heading', { name: 'Trending this week' })).toBeTruthy();
  });

  it('lists the newest posts in Latest from users, newest first, with no 0 counts', async () => {
    homeApi.fetchHomePosts.mockResolvedValue([
      makeSummary({ id: 'p2', title: 'Older post', vote_count: 0, reply_count: 0, status: 'open', created_at: new Date(Date.now() - 3600_000).toISOString() }),
      makeSummary({ id: 'p1', title: 'Newest post', vote_count: 0, reply_count: 0, status: 'open', created_at: new Date().toISOString() }),
    ]);
    renderHome();
    expect(await screen.findByRole('heading', { name: 'Latest from users' })).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Latest posts' });
    const rows = within(list).getAllByRole('article');
    expect(rows[0]?.textContent).toContain('Newest post');
    const vote = within(rows[0]!).getByRole('button', { name: 'Upvote, 0 votes' });
    expect(vote.textContent).toBe('');
    expect(list.textContent).not.toMatch(/\bOpen\b/);
  });

  it('keeps Latest from users to six posts', async () => {
    homeApi.fetchHomePosts.mockResolvedValue(
      Array.from({ length: 9 }, (_, i) => makeSummary({ id: `p${i}`, title: `Post ${i}`, created_at: new Date(Date.now() - i * 60_000).toISOString() })),
    );
    renderHome();
    const list = await screen.findByRole('list', { name: 'Latest posts' });
    expect(within(list).getAllByRole('article')).toHaveLength(6);
  });

  it('upvoting signed out lights +1 locally while sign-up is open, reverts on close, and writes nothing', async () => {
    homeApi.fetchHomePosts.mockResolvedValue([makeSummary({ title: 'Voteable', vote_count: 3 })]);
    renderHome();
    fireEvent.click(await screen.findByRole('button', { name: 'Upvote, 3 votes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save your upvote' });
    expect(within(dialog).getByText('Sign up to add your vote and get notified when its status changes.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove upvote, 4 votes' }).getAttribute('aria-pressed')).toBe('true');
    expect(postsApi.setVote).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'Upvote, 3 votes' }).getAttribute('aria-pressed')).toBe('false');
    expect(postsApi.setVote).not.toHaveBeenCalled();
  });

  it('shows Just shipped with the team note when something shipped recently', async () => {
    homeApi.fetchJustShipped.mockResolvedValue([
      { post: makeSummary({ title: 'Channel switcher', status: 'shipped', vote_count: 0 }), shipped_at: new Date().toISOString(), note: 'Live in Settings.' },
    ]);
    renderHome();
    expect(await screen.findByRole('heading', { name: 'Just shipped' })).toBeTruthy();
    expect(screen.getByText('Requests teams delivered in the last 30 days')).toBeTruthy();
    expect(screen.getByText('“Live in Settings.”')).toBeTruthy();
  });

  it('lists companies with two or more products', async () => {
    boardsApi.fetchHubs.mockResolvedValue([FIGMA_HUB]);
    renderHome();
    const companies = await screen.findByRole('list', { name: 'Companies' });
    expect(within(companies).getByRole('link', { name: /Figma/ }).getAttribute('href')).toBe('/h/figma');
    expect(companies.textContent).toContain('2 products · 7 posts');
  });

  it('lists the newest boards in New on Publisense, each with Follow', async () => {
    renderHome();
    const list = await screen.findByRole('list', { name: 'New boards' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(within(list).getAllByRole('button', { name: /^Follow / }).length).toBe(4);
  });
});

describe('signed-out Home: hero search', () => {
  it('shows recent searches with remove and clear, then popular products', async () => {
    rememberSearch('dark mode');
    rememberSearch('figma annotations');
    renderHome();
    const input = await screen.findByRole('combobox', { name: 'Search products or posts' });
    fireEvent.focus(input);
    const list = screen.getByRole('listbox', { name: 'Suggestions' });
    expect(within(list).getByRole('group', { name: 'Recent searches' })).toBeTruthy();
    fireEvent.click(within(list).getByRole('button', { name: 'Remove figma annotations' }));
    expect(within(list).queryByText('figma annotations')).toBeNull();
    expect(JSON.parse(window.localStorage.getItem('publisense:recent-searches') ?? '[]')).toEqual(['dark mode']);
    fireEvent.click(within(list).getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(within(list).getByRole('group', { name: 'Popular searches' })).toBeTruthy());
    expect(within(list).getByText('Cursor')).toBeTruthy();
  });

  it('typing lists matching products with the match in bold, a search row, and Enter opens the active option', async () => {
    const { router } = renderHome();
    const input = await screen.findByRole('combobox', { name: 'Search products or posts' });
    await screen.findByRole('heading', { name: 'Most active' });
    fireEvent.change(input, { target: { value: 'fig' } });
    const list = screen.getByRole('listbox', { name: 'Suggestions' });
    const products = within(list).getByRole('group', { name: 'Products' });
    expect(within(products).getAllByRole('option')).toHaveLength(2);
    expect(products.querySelector('b')?.textContent).toBe('Fig');
    expect(within(list).getByText('Search for “fig”')).toBeTruthy();
    expect(within(list).queryByText(/as a product/)).toBeNull();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.getAttribute('aria-activedescendant')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/b\/fig/));
  });

  it('offers to add the product when nothing matches, and Enter with nothing active searches', async () => {
    const { router } = renderHome();
    const input = await screen.findByRole('combobox', { name: 'Search products or posts' });
    await screen.findByRole('heading', { name: 'Most active' });
    fireEvent.change(input, { target: { value: 'Zorblax' } });
    expect(screen.getByText('Add “Zorblax” as a product')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.getAttribute('aria-expanded')).toBe('false');
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(router.state.location.search).toBe('?q=Zorblax'));
    expect(JSON.parse(window.localStorage.getItem('publisense:recent-searches') ?? '[]')).toEqual(['Zorblax']);
  });
});
