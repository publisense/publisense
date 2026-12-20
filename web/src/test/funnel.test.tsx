import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { HUMAN_MIN_DWELL_MS, noteViewerForFunnel, markSignInOpened, startHumanSignal } from '../api/funnel';
import { markAuthReturn, resetFunnelFlags } from '../api/funnelFlags';
import { AuthDialog } from '../shell/AuthDialog';
import { ComposerProvider, useComposer } from '../shell/composer';
import { CURSOR, FIGMA, FIGMA_HUB, SUPABASE } from './boardFixtures';
import { renderWith, TEST_VIEWER } from './renderApp';

// Honest sign-up funnel (0080): the events the app sends, checked at the analytics boundary.
const analytics = vi.hoisted(() => ({
  recordEvent: vi.fn(),
  recordEventBeforeLeaving: vi.fn(() => null),
}));
vi.mock('../api/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/analytics')>()),
  ...analytics,
}));

const authApi = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signInWithGoogle: vi.fn(),
  fetchAuthCapabilities: vi.fn(),
}));
vi.mock('../api/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/auth')>()),
  signInWithPassword: authApi.signInWithPassword,
  signUp: authApi.signUp,
  signInWithGoogle: authApi.signInWithGoogle,
  useAuthCapabilities: () => authApi.fetchAuthCapabilities(),
}));

const boardsApi = vi.hoisted(() => ({ fetchBoards: vi.fn(), fetchHubs: vi.fn(), searchAll: vi.fn() }));
const postsApi = vi.hoisted(() => ({ fetchSimilar: vi.fn(), createPost: vi.fn(), seedPost: vi.fn(), setVote: vi.fn() }));
const modApi = vi.hoisted(() => ({ fetchIsPlatformAdmin: vi.fn() }));
const draftsApi = vi.hoisted(() => ({ fetchDrafts: vi.fn(), saveDraft: vi.fn(), deleteDraft: vi.fn() }));
vi.mock('../api/drafts', async (importOriginal) => ({ ...(await importOriginal<typeof import('../api/drafts')>()), ...draftsApi }));
vi.mock('../api/moderation', async (importOriginal) => ({ ...(await importOriginal<typeof import('../api/moderation')>()), ...modApi }));
vi.mock('../api/boards', async (importOriginal) => ({ ...(await importOriginal<typeof import('../api/boards')>()), ...boardsApi }));
vi.mock('../api/posts', async (importOriginal) => ({ ...(await importOriginal<typeof import('../api/posts')>()), ...postsApi }));

const kinds = () => analytics.recordEvent.mock.calls.map((c) => c[0]);

beforeEach(() => {
  vi.clearAllMocks();
  analytics.recordEventBeforeLeaving.mockReturnValue(null);
  resetFunnelFlags();
  window.sessionStorage.clear();
  window.localStorage.clear();
  authApi.fetchAuthCapabilities.mockReturnValue({ google: true, confirmEmail: true });
  authApi.signInWithGoogle.mockResolvedValue({ error: null });
  authApi.signInWithPassword.mockResolvedValue({ error: null });
  boardsApi.fetchBoards.mockResolvedValue([CURSOR, FIGMA, SUPABASE]);
  boardsApi.fetchHubs.mockResolvedValue([FIGMA_HUB]);
  postsApi.fetchSimilar.mockResolvedValue([]);
  modApi.fetchIsPlatformAdmin.mockResolvedValue(false);
  draftsApi.fetchDrafts.mockResolvedValue([]);
});

describe("funnel: 'human'", () => {
  function clock(start = 10_000) {
    let t = start;
    return { now: () => t, advance: (ms: number) => (t += ms) };
  }

  it('is never sent by page load alone', () => {
    const c = clock();
    const stop = startHumanSignal({ requireTrusted: false, now: c.now });
    c.advance(5_000);
    window.dispatchEvent(new Event('load'));
    expect(analytics.recordEvent).not.toHaveBeenCalled();
    stop();
  });

  it('fires once on the first interaction after the minimum dwell, and not again', () => {
    const c = clock();
    const stop = startHumanSignal({ requireTrusted: false, now: c.now });

    // Too soon after load: ignored, but still listening.
    c.advance(HUMAN_MIN_DWELL_MS - 1);
    fireEvent.pointerDown(document.body);
    expect(analytics.recordEvent).not.toHaveBeenCalled();

    c.advance(500);
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(analytics.recordEvent).toHaveBeenCalledTimes(1);
    expect(analytics.recordEvent).toHaveBeenCalledWith('human');

    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(document.body, { key: 'b' });
    expect(analytics.recordEvent).toHaveBeenCalledTimes(1);
    stop();

    // A remount in the same visit (same tab) does not send it again.
    const stop2 = startHumanSignal({ requireTrusted: false, now: c.now });
    c.advance(5_000);
    fireEvent.pointerDown(document.body);
    expect(analytics.recordEvent).toHaveBeenCalledTimes(1);
    stop2();
  });

  it('counts a scroll only when the page actually moved', () => {
    const c = clock();
    const stop = startHumanSignal({ requireTrusted: false, now: c.now });
    c.advance(2_000);
    fireEvent.scroll(window);
    expect(analytics.recordEvent).not.toHaveBeenCalled();

    Object.defineProperty(window, 'scrollY', { configurable: true, value: 120 });
    fireEvent.scroll(window);
    expect(kinds()).toEqual(['human']);
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
    stop();
  });

  it('ignores events a script dispatched (not trusted) by default', () => {
    const c = clock();
    const stop = startHumanSignal({ now: c.now });
    c.advance(5_000);
    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(analytics.recordEvent).not.toHaveBeenCalled();
    stop();
  });
});

describe('funnel: sign_in_started', () => {
  it('sends method google when Continue with Google is pressed', () => {
    renderWith(<AuthDialog open initialMode="signin" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(analytics.recordEventBeforeLeaving).toHaveBeenCalledWith('sign_in_started', { meta: { method: 'google' } });
    expect(authApi.signInWithGoogle).toHaveBeenCalledTimes(1);
  });

  it('sends method email when the email form is submitted, and not for an invalid form', () => {
    renderWith(<AuthDialog open initialMode="signin" onClose={vi.fn()} />);
    const email = screen.getByRole('textbox', { name: 'Email address' });

    fireEvent.change(email, { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(analytics.recordEventBeforeLeaving).not.toHaveBeenCalled();

    fireEvent.change(email, { target: { value: 'ada@example.org' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct horse' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(analytics.recordEventBeforeLeaving).toHaveBeenCalledTimes(1);
    expect(analytics.recordEventBeforeLeaving).toHaveBeenCalledWith('sign_in_started', { meta: { method: 'email' } });
  });
});

describe('funnel: sign_in_completed', () => {
  it('fires once when a viewer appears after sign-in was opened in this visit', () => {
    noteViewerForFunnel(TEST_VIEWER.id);
    expect(analytics.recordEvent).not.toHaveBeenCalled(); // already signed in: nothing

    markSignInOpened();
    noteViewerForFunnel(null);
    expect(analytics.recordEvent).not.toHaveBeenCalled();
    noteViewerForFunnel(TEST_VIEWER.id);
    noteViewerForFunnel(TEST_VIEWER.id);
    expect(kinds()).toEqual(['sign_in_completed']);
  });

  it('fires after an OAuth or email-link return', () => {
    markAuthReturn();
    noteViewerForFunnel(TEST_VIEWER.id);
    expect(kinds()).toEqual(['sign_in_completed']);
  });
});

describe('funnel: guest_post_submit', () => {
  function Opener() {
    const { openComposer } = useComposer();
    return (
      <button type="button" onClick={() => openComposer()}>
        Open composer
      </button>
    );
  }

  it('fires when a signed-out visitor presses Post', async () => {
    renderWith(
      <ComposerProvider>
        <Routes>
          <Route path="/" element={<Opener />} />
        </Routes>
      </ComposerProvider>,
      { viewer: null },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open composer' }));
    const dialog = await screen.findByRole('dialog', { name: 'Post feedback' });

    const product = within(dialog).getByRole('combobox', { name: 'Product' });
    fireEvent.focus(product);
    fireEvent.change(product, { target: { value: 'postgres' } });
    fireEvent.click(await within(dialog).findByRole('option', { name: /Supabase/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: /Type/ }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Feature request/ }));
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Title' }), { target: { value: 'Branching for preview databases' } });

    expect(kinds()).not.toContain('guest_post_submit');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Post' }));

    await screen.findByRole('dialog', { name: 'Post your feedback' });
    expect(analytics.recordEvent).toHaveBeenCalledWith('guest_post_submit', { boardId: SUPABASE.id });
    expect(kinds().filter((k) => k === 'guest_post_submit')).toHaveLength(1);
    // The sign-in dialog it opens is still logged as auth_open.
    expect(kinds()).toContain('auth_open');
    expect(postsApi.createPost).not.toHaveBeenCalled();
  });
});
