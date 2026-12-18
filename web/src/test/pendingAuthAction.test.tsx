import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import {
  clearPendingAuthAction,
  consumePendingAuthAction,
  normalizeReturnPath,
  peekPendingAuthAction,
  PENDING_AUTH_ACTION_KEY,
  PENDING_AUTH_ACTION_TTL_MS,
  savePendingAuthAction,
} from '../lib/pendingAuthAction';
import { savePostDraft } from '../lib/postDraft';
import type { Viewer } from '../lib/viewer';
import { PostPage } from '../pages/PostPage';
import { VoteButton } from '../posts/VoteButton';
import { AddProductProvider } from '../products/AddProductDialog';
import { ComposerProvider } from '../shell/composer';
import { OnboardingDialog } from '../shell/OnboardingDialog';
import { PendingActionWatcher } from '../shell/PendingActionWatcher';
import { CURSOR, FIGMA_HUB } from './boardFixtures';
import { makePost, makeReply, OTHER } from './postFixtures';
import { renderWith, TEST_VIEWER } from './renderApp';

const authApi = vi.hoisted(() => ({
  signInWithGoogle: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  markOnboarded: vi.fn(),
  useAuthCapabilities: vi.fn(),
}));

const postsApi = vi.hoisted(() => ({
  fetchPost: vi.fn(),
  fetchReplies: vi.fn(),
  fetchStatusEvents: vi.fn(),
  fetchRelated: vi.fn(),
  fetchSimilar: vi.fn(),
  setVote: vi.fn(),
  setPostFollow: vi.fn(),
}));

const boardsApi = vi.hoisted(() => ({
  fetchBoard: vi.fn(),
  fetchBoards: vi.fn(),
  fetchHubs: vi.fn(),
  fetchIsBoardTeam: vi.fn(),
  fetchFollowedScopes: vi.fn(),
  setScopeFollow: vi.fn(),
}));

const draftsApi = vi.hoisted(() => ({
  fetchDrafts: vi.fn(),
  saveDraft: vi.fn(),
  deleteDraft: vi.fn(),
}));

const modApi = vi.hoisted(() => ({
  fetchIsPlatformAdmin: vi.fn(),
}));

vi.mock('../api/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/auth')>()),
  signInWithGoogle: authApi.signInWithGoogle,
  signInWithPassword: authApi.signInWithPassword,
  signUp: authApi.signUp,
  markOnboarded: authApi.markOnboarded,
  useAuthCapabilities: () => authApi.useAuthCapabilities(),
}));

vi.mock('../api/posts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/posts')>()),
  fetchPost: postsApi.fetchPost,
  fetchReplies: postsApi.fetchReplies,
  fetchStatusEvents: postsApi.fetchStatusEvents,
  fetchRelated: postsApi.fetchRelated,
  fetchSimilar: postsApi.fetchSimilar,
  setVote: postsApi.setVote,
  setPostFollow: postsApi.setPostFollow,
}));

vi.mock('../api/boards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/boards')>()),
  fetchBoard: boardsApi.fetchBoard,
  fetchBoards: boardsApi.fetchBoards,
  fetchHubs: boardsApi.fetchHubs,
  fetchIsBoardTeam: boardsApi.fetchIsBoardTeam,
  fetchFollowedScopes: boardsApi.fetchFollowedScopes,
  setScopeFollow: boardsApi.setScopeFollow,
}));

vi.mock('../api/drafts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/drafts')>()),
  fetchDrafts: draftsApi.fetchDrafts,
  saveDraft: draftsApi.saveDraft,
  deleteDraft: draftsApi.deleteDraft,
}));

vi.mock('../api/moderation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/moderation')>()),
  fetchIsPlatformAdmin: modApi.fetchIsPlatformAdmin,
}));

const NEW_VIEWER: Viewer = { ...TEST_VIEWER, onboard: true };

function renderShell(path: string, viewer: Viewer | null = null) {
  return renderWith(
    <AddProductProvider>
      <ComposerProvider>
        <PendingActionWatcher />
        <OnboardingDialog />
        <Routes>
          <Route path="/" element={<h1>Home page</h1>} />
          <Route path="/b/:slug" element={<h1>Board page</h1>} />
          <Route path="/post/:id" element={<PostPage />} />
        </Routes>
      </ComposerProvider>
    </AddProductProvider>,
    { path, viewer },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  authApi.useAuthCapabilities.mockReturnValue({ google: true, confirmEmail: true });
  authApi.signInWithGoogle.mockResolvedValue({ error: null });
  authApi.signInWithPassword.mockResolvedValue({ error: null });
  authApi.signUp.mockResolvedValue({ error: null, needsConfirmation: true });
  authApi.markOnboarded.mockResolvedValue(undefined);
  postsApi.fetchPost.mockResolvedValue(makePost());
  postsApi.fetchReplies.mockResolvedValue([]);
  postsApi.fetchStatusEvents.mockResolvedValue([]);
  postsApi.fetchRelated.mockResolvedValue([]);
  postsApi.fetchSimilar.mockResolvedValue([]);
  postsApi.setVote.mockResolvedValue(undefined);
  postsApi.setPostFollow.mockResolvedValue(undefined);
  boardsApi.fetchBoard.mockResolvedValue(CURSOR);
  boardsApi.fetchBoards.mockResolvedValue([CURSOR]);
  boardsApi.fetchHubs.mockResolvedValue([FIGMA_HUB]);
  boardsApi.fetchIsBoardTeam.mockResolvedValue(false);
  boardsApi.fetchFollowedScopes.mockResolvedValue(new Set());
  boardsApi.setScopeFollow.mockResolvedValue(undefined);
  draftsApi.fetchDrafts.mockResolvedValue([]);
  draftsApi.saveDraft.mockResolvedValue('d0000000-0000-4000-8000-000000000001');
  draftsApi.deleteDraft.mockResolvedValue(undefined);
  modApi.fetchIsPlatformAdmin.mockResolvedValue(false);
});

describe('pendingAuthAction storage', () => {
  it('saves, peeks, consumes once, and clears pending actions', () => {
    savePendingAuthAction({ type: 'upvote', postId: 'p1', returnPath: '/post/p1?tab=top' });
    expect(peekPendingAuthAction()).toMatchObject({ type: 'upvote', postId: 'p1', returnPath: '/post/p1?tab=top' });
    const first = consumePendingAuthAction();
    expect(first).toMatchObject({ type: 'upvote', postId: 'p1', returnPath: '/post/p1?tab=top' });
    expect(consumePendingAuthAction()).toBeNull();

    savePendingAuthAction({ type: 'follow', target: 'board', targetId: 'b1', name: 'Cursor', returnPath: '/b/cursor' });
    clearPendingAuthAction();
    expect(peekPendingAuthAction()).toBeNull();
  });

  it('drops expired or malformed actions and blocks off-site return paths', () => {
    window.localStorage.setItem(
      PENDING_AUTH_ACTION_KEY,
      JSON.stringify({ type: 'upvote', postId: 'p1', returnPath: '/post/p1', ts: Date.now() - PENDING_AUTH_ACTION_TTL_MS - 1000 }),
    );
    expect(peekPendingAuthAction()).toBeNull();
    expect(window.localStorage.getItem(PENDING_AUTH_ACTION_KEY)).toBeNull();

    window.localStorage.setItem(PENDING_AUTH_ACTION_KEY, '{not-json');
    expect(peekPendingAuthAction()).toBeNull();

    expect(normalizeReturnPath('https://evil.example/steal')).toBe('/');
    expect(normalizeReturnPath('//evil.example/steal')).toBe('/');
    expect(normalizeReturnPath('/b/cursor?sort=new')).toBe('/b/cursor?sort=new');
  });
});

describe('optimistic signed-out upvote', () => {
  it('lights +1 while sign-up is open, reverts on cancel, and never calls setVote', async () => {
    const post = makePost({ vote_count: 4, voted: false });
    renderWith(<VoteButton post={post} />, { path: `/post/${post.id}` });

    const btn = screen.getByRole('button', { name: 'Upvote, 4 votes' });
    expect(btn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(btn);
    const dialog = await screen.findByRole('dialog', { name: 'Save your upvote' });
    expect(screen.getByRole('button', { name: 'Upvote, 5 votes' }).getAttribute('aria-pressed')).toBe('true');
    expect(postsApi.setVote).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'Upvote, 4 votes' }).getAttribute('aria-pressed')).toBe('false');
    expect(window.localStorage.getItem(PENDING_AUTH_ACTION_KEY)).toBeNull();
    expect(postsApi.setVote).not.toHaveBeenCalled();
  });

  it('keeps the pending upvote after submitting sign-up even when the confirm screen is closed', async () => {
    const post = makePost({ vote_count: 0, voted: false });
    renderWith(<VoteButton post={post} />, { path: `/post/${post.id}` });

    fireEvent.click(screen.getByRole('button', { name: 'Upvote, 0 votes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save your upvote' });
    expect(screen.getByRole('button', { name: 'Upvote, 1 vote' }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Name' }), { target: { value: 'Nia' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Email address' }), { target: { value: 'nia@b.co' } });
    fireEvent.change(within(dialog).getByLabelText('Password'), { target: { value: 'Long-enough-1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create account' }));

    const confirm = await screen.findByRole('dialog', { name: 'Confirm your email' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Close' }));

    // Still signed out until email confirmation, so the visual button reverts while storage keeps the pending upvote.
    expect(screen.getByRole('button', { name: 'Upvote, 0 votes' }).getAttribute('aria-pressed')).toBe('false');
    expect(peekPendingAuthAction()).toMatchObject({ type: 'upvote', postId: post.id, returnPath: `/post/${post.id}` });
    expect(postsApi.setVote).not.toHaveBeenCalled();
  });

  it('re-persists the pending action right before Google OAuth redirect', async () => {
    const post = makePost({ vote_count: 2, voted: false });
    renderWith(<VoteButton post={post} />, { path: `/post/${post.id}` });

    fireEvent.click(screen.getByRole('button', { name: 'Upvote, 2 votes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save your upvote' });
    // Simulate storage cleared before clicking Continue with Google.
    clearPendingAuthAction();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue with Google' }));

    await waitFor(() => expect(authApi.signInWithGoogle).toHaveBeenCalledTimes(1));
    expect(peekPendingAuthAction()).toMatchObject({ type: 'upvote', postId: post.id, returnPath: `/post/${post.id}` });
  });
});

describe('PendingActionWatcher restore after sign-in', () => {
  it('returns to the post page, casts the upvote, and skips OnboardingDialog', async () => {
    const post = makePost({ vote_count: 4, voted: false });
    postsApi.fetchPost.mockResolvedValue(post);
    savePendingAuthAction({ type: 'upvote', postId: post.id, returnPath: `/post/${post.id}` });

    // Simulate landing on `/` from the email confirmation link as a brand-new account.
    const { router } = renderShell('/', NEW_VIEWER);

    await waitFor(() => expect(router.state.location.pathname).toBe(`/post/${post.id}`));
    await waitFor(() => expect(postsApi.setVote).toHaveBeenCalledWith(post.id, NEW_VIEWER.id, true));
    expect(await screen.findByText('Upvoted · you’ll get updates on this post')).toBeTruthy();
    expect(peekPendingAuthAction()).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Follow a few products' })).toBeNull();
  });

  it('returns to the board page, reopens the composer with any saved draft, and skips onboarding', async () => {
    savePostDraft(NEW_VIEWER.id, {
      board: 'cursor',
      type: 'feature',
      platform: null,
      title: 'Offline mode draft',
      body: 'Keep working on flights',
      images: [],
    });
    savePendingAuthAction({ type: 'post', board: 'cursor', returnPath: '/b/cursor' });

    const { router } = renderShell('/', NEW_VIEWER);

    await waitFor(() => expect(router.state.location.pathname).toBe('/b/cursor'));
    const composer = await screen.findByRole('dialog', { name: 'Post feedback' });
    expect(await within(composer).findByText('Cursor')).toBeTruthy();
    expect((within(composer).getByRole('textbox', { name: 'Title' }) as HTMLInputElement).value).toBe('Offline mode draft');
    expect((within(composer).getByRole('textbox', { name: /Details/ }) as HTMLTextAreaElement).value).toBe('Keep working on flights');
    expect(screen.queryByRole('dialog', { name: 'Follow a few products' })).toBeNull();
  });

  it('returns to the post page and focuses the top-level reply box', async () => {
    const post = makePost();
    postsApi.fetchPost.mockResolvedValue(post);
    savePendingAuthAction({ type: 'reply', postId: post.id, parentId: null, returnPath: `/post/${post.id}` });

    const { router } = renderShell('/', NEW_VIEWER);

    await waitFor(() => expect(router.state.location.pathname).toBe(`/post/${post.id}`));
    const box = await screen.findByRole('textbox', { name: 'Add a reply' });
    await waitFor(() => expect(document.activeElement).toBe(box));
    expect(screen.queryByRole('dialog', { name: 'Follow a few products' })).toBeNull();
  });

  it('returns to the post page and opens the inline reply box for a nested reply', async () => {
    const post = makePost({ reply_count: 1 });
    const root = makeReply(post, { author: OTHER, author_id: OTHER.id, body: 'Great idea' });
    postsApi.fetchPost.mockResolvedValue(post);
    postsApi.fetchReplies.mockResolvedValue([root]);
    savePendingAuthAction({ type: 'reply', postId: post.id, parentId: root.id, returnPath: `/post/${post.id}` });

    const { router } = renderShell('/', NEW_VIEWER);

    await waitFor(() => expect(router.state.location.pathname).toBe(`/post/${post.id}`));
    const nestedBox = await screen.findByRole('textbox', { name: 'Reply to this thread' });
    await waitFor(() => expect(document.activeElement).toBe(nestedBox));
  });

  it('returns to the board page, completes a pending board follow, and skips onboarding', async () => {
    savePendingAuthAction({ type: 'follow', target: 'board', targetId: CURSOR.id, name: CURSOR.name, returnPath: '/b/cursor' });

    const { router } = renderShell('/', NEW_VIEWER);

    await waitFor(() => expect(router.state.location.pathname).toBe('/b/cursor'));
    await waitFor(() => expect(boardsApi.setScopeFollow).toHaveBeenCalledWith('board', CURSOR.id, NEW_VIEWER.id, true));
    expect(await screen.findByText('Following Cursor')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Follow a few products' })).toBeNull();
    cleanup();
  });
});
