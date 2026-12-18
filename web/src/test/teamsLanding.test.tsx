import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Board } from '../api/boards';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../App';
import { Providers } from '../Providers';
import { shellLayoutFor } from '../shell/layout';
import { statusAt, votesAt } from '../teams/HeroDemo';
import { pickLogoBoards } from '../teams/TeamsPage';

const boardsApi = vi.hoisted(() => ({ fetchBoards: vi.fn() }));
vi.mock('../api/boards', async (importOriginal) => ({ ...(await importOriginal<typeof import('../api/boards')>()), ...boardsApi }));

function board(i: number, over: Partial<Board> = {}): Board {
  return {
    id: `b${i}`, slug: `board-${i}`, name: `Board ${i}`, tagline: '', site: null, color: '#000', logo_path: `logos/${i}.png`,
    category: null, hub_id: null, claimed_at: null, created_at: '2026-01-01', follower_count: 0, post_count: i, status: 'live', created_by: null,
    ...over,
  };
}

beforeEach(() => {
  boardsApi.fetchBoards.mockReset();
  boardsApi.fetchBoards.mockResolvedValue([]);
});

function renderTeams() {
  const router = createMemoryRouter(routes, { initialEntries: ['/teams'] });
  return render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
}

describe('/teams marketing page', () => {
  it('lazy-loads into its own chrome with the hero headline', async () => {
    renderTeams();
    const h1 = await screen.findByRole('heading', { level: 1 });
    expect(h1.textContent).toBe('Your users are already talking. Answer them in public.');
    // Its own nav, not the app TopBar.
    expect(screen.getByRole('navigation', { name: 'On this page' })).toBeTruthy();
    expect(screen.queryByRole('complementary', { name: 'Sidebar' })).toBeNull();
  });

  it('uses the site footer at the page width, with the in-page anchors in the top bar', async () => {
    renderTeams();
    await screen.findByRole('heading', { level: 1 });
    const nav = screen.getByRole('navigation', { name: 'On this page' });
    expect(within(nav).getByRole('link', { name: 'How it works' }).getAttribute('href')).toBe('#how');
    expect(within(nav).getByRole('link', { name: 'Pricing' }).getAttribute('href')).toBe('#pricing');
    expect(within(nav).getByRole('link', { name: 'FAQ' }).getAttribute('href')).toBe('#faq');
    const footer = screen.getByRole('contentinfo', { name: 'Site footer' });
    expect(footer.querySelector('.max-w-landing')).toBeTruthy();
    expect(within(footer).getByRole('link', { name: 'Feed' }).getAttribute('href')).toBe('/feed');
    expect(within(footer).getByRole('link', { name: 'Pricing' }).getAttribute('href')).toBe('/teams#pricing');
    expect(within(footer).queryByRole('link', { name: 'FAQ' })).toBeNull();
    expect(within(footer).getAllByRole('link', { name: /Publisense on X/ })).toHaveLength(1);
  });

  it('links "Find your product" to search and has no testimonials section', async () => {
    renderTeams();
    await screen.findByRole('heading', { level: 1 });
    for (const link of screen.getAllByRole('link', { name: 'Find your product' })) {
      expect(link.getAttribute('href')).toBe('/search');
    }
    expect(screen.getAllByRole('button', { name: /Claim your board/ }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('region', { name: 'Proof' })).toBeNull();
  });

  it('switches size tabs with the keyboard and opens FAQ answers', async () => {
    renderTeams();
    await screen.findByRole('heading', { level: 1 });
    const tablist = screen.getByRole('tablist', { name: 'Team size' });
    const [first, second] = within(tablist).getAllByRole('tab');
    expect(first?.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(tablist, { key: 'ArrowRight' });
    expect(second?.getAttribute('aria-selected')).toBe('true');

    const q = screen.getByRole('button', { name: 'Do we have to install anything?' });
    expect(q.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(q);
    expect(q.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(/no SDK and no widget/)).toBeTruthy();
  });

  it('shows four pricing tiers with an annual/monthly toggle (annual by default)', async () => {
    renderTeams();
    await screen.findByRole('heading', { level: 1 });
    const pricing = screen.getByRole('region', { name: 'Pricing' });
    for (const name of ['Free', 'Team', 'Hub', 'Enterprise']) {
      expect(within(pricing).getByRole('heading', { level: 3, name })).toBeTruthy();
    }
    const annual = within(pricing).getByRole('radio', { name: 'Annual' });
    const monthly = within(pricing).getByRole('radio', { name: 'Monthly' });
    expect(annual.getAttribute('aria-checked')).toBe('true');
    expect(within(pricing).getByText('$39')).toBeTruthy();
    expect(within(pricing).getByText('$119')).toBeTruthy();
    expect(within(pricing).queryByText('$129')).toBeNull();
    expect(within(pricing).getByText('Prices may change before general availability.')).toBeTruthy();
    fireEvent.click(monthly);
    expect(monthly.getAttribute('aria-checked')).toBe('true');
    expect(within(pricing).getByText('$49')).toBeTruthy();
    expect(within(pricing).getByText('$149')).toBeTruthy();
    expect(within(pricing).queryByText('$39')).toBeNull();
    expect(within(pricing).getByText(/\+\$25\/mo per extra/)).toBeTruthy();
    expect(within(pricing).getByRole('button', { name: /Claim your board free/ })).toBeTruthy();
    expect(within(pricing).getAllByRole('button', { name: 'Request early access' })).toHaveLength(2);
    expect(within(pricing).getByRole('link', { name: 'Contact sales' }).getAttribute('href')).toBe('/contact');
  });

  it('trust section links the real legal pages and states account export and deletion', async () => {
    renderTeams();
    const trust = await screen.findByRole('region', { name: 'Trust and privacy' });
    expect(within(trust).getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe('/privacy');
    expect(within(trust).getByRole('link', { name: 'Terms of Service' }).getAttribute('href')).toBe('/terms');
    expect(within(trust).getByText(/delete your account anytime from Settings/)).toBeTruthy();
  });

  it('logo wall shows live boards with logos, linking to their boards', async () => {
    boardsApi.fetchBoards.mockResolvedValue([
      ...Array.from({ length: 8 }, (_, i) => board(i + 1)),
      board(20, { logo_path: null, name: 'No Logo' }),
      board(21, { status: 'pending', name: 'Pending Board' }),
    ]);
    renderTeams();
    const wall = await screen.findByRole('region', { name: 'Products people are already posting about' });
    const link = (await within(wall).findAllByRole('link', { name: 'Board 8' }))[0];
    expect(link?.getAttribute('href')).toBe('/b/board-8');
    expect(within(wall).queryByText('No Logo')).toBeNull();
    expect(within(wall).queryByText('Pending Board')).toBeNull();
  });

  it('logo wall keeps skeleton tiles when fewer than 6 boards have logos', async () => {
    boardsApi.fetchBoards.mockResolvedValue([board(1), board(2), board(3)]);
    renderTeams();
    const wall = await screen.findByRole('region', { name: 'Products people are already posting about' });
    expect(within(wall).queryAllByRole('link')).toHaveLength(0);
    expect(within(wall).getByTestId('logo-wall').getAttribute('aria-busy')).toBe('true');
  });

  it('pickLogoBoards keeps live boards with logos, most active first', () => {
    const picked = pickLogoBoards([board(1), board(5), board(3, { logo_path: null }), board(9, { status: 'rejected' })]);
    expect(picked.map((b) => b.slug)).toEqual(['board-5', 'board-1']);
  });

  it('uses the bare shell chrome', () => {
    expect(shellLayoutFor([{ chrome: 'bare' }])).toEqual({ nav: false, rail: false, width: 'wide', chrome: 'bare', fill: false });
  });

  it('hero timeline steps through statuses and ticks votes 231 → 248', () => {
    expect(statusAt(0)).toBe('under_review');
    expect(statusAt(2400)).toBe('planned');
    expect(statusAt(3600)).toBe('in_progress');
    expect(statusAt(5200)).toBe('shipped');
    expect(votesAt(0)).toBe(231);
    expect(votesAt(4400)).toBeGreaterThan(231);
    expect(votesAt(4400)).toBeLessThan(248);
    expect(votesAt(5200)).toBe(248);
  });
});
