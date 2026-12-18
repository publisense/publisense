import { useSyncExternalStore } from 'react';

/**
 * Remembers what a signed-out visitor was trying to do (upvote, post, reply,
 * follow) across Google OAuth redirects and email confirmation links (which
 * often open in a new tab). Stored in localStorage with a 60-minute TTL
 * matching Supabase email link lifetimes.
 */

export type PendingFollowTarget = 'board' | 'hub' | 'post' | 'user';

export type PendingAuthActionInput =
  | { type: 'upvote'; postId: string; returnPath?: string }
  | { type: 'post'; board?: string; hub?: string; title?: string; returnPath?: string }
  | { type: 'reply'; postId: string; parentId?: string | null; returnPath?: string }
  | { type: 'follow'; target: PendingFollowTarget; targetId: string; name?: string; returnPath?: string };

export type PendingAuthAction =
  | { type: 'upvote'; postId: string; returnPath: string; ts: number }
  | { type: 'post'; board?: string; hub?: string; title?: string; returnPath: string; ts: number }
  | { type: 'reply'; postId: string; parentId?: string | null; returnPath: string; ts: number }
  | { type: 'follow'; target: PendingFollowTarget; targetId: string; name?: string; returnPath: string; ts: number };

export interface PendingReplyFocus {
  postId: string;
  parentId: string | null;
}

export const PENDING_AUTH_ACTION_KEY = 'publisense:pending-auth-action';
/** Matches the 1-hour expiry of Supabase sign-up confirmation links. */
export const PENDING_AUTH_ACTION_TTL_MS = 60 * 60_000;

const FOLLOW_TARGETS = new Set<string>(['board', 'hub', 'post', 'user']);

function isFollowTarget(value: unknown): value is PendingFollowTarget {
  return typeof value === 'string' && FOLLOW_TARGETS.has(value);
}

/** Only allow same-origin relative paths so storage can never redirect off-site. */
export function normalizeReturnPath(raw: string | undefined): string {
  if (typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }
  if (typeof window !== 'undefined') {
    const current = `${window.location.pathname}${window.location.search}`;
    if (current.startsWith('/') && !current.startsWith('//')) return current;
  }
  return '/';
}

function parsePendingAuthAction(raw: string): PendingAuthAction | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const obj = value as Record<string, unknown>;
    if (typeof obj.ts !== 'number' || !Number.isFinite(obj.ts)) return null;
    if (Date.now() - obj.ts > PENDING_AUTH_ACTION_TTL_MS) return null;
    const returnPath = typeof obj.returnPath === 'string' && obj.returnPath.startsWith('/') && !obj.returnPath.startsWith('//') ? obj.returnPath : '/';

    switch (obj.type) {
      case 'upvote':
        if (typeof obj.postId !== 'string' || !obj.postId) return null;
        return { type: 'upvote', postId: obj.postId, returnPath, ts: obj.ts };
      case 'post': {
        const action: Extract<PendingAuthAction, { type: 'post' }> = { type: 'post', returnPath, ts: obj.ts };
        if (typeof obj.board === 'string' && obj.board) action.board = obj.board;
        if (typeof obj.hub === 'string' && obj.hub) action.hub = obj.hub;
        if (typeof obj.title === 'string' && obj.title) action.title = obj.title;
        return action;
      }
      case 'reply': {
        if (typeof obj.postId !== 'string' || !obj.postId) return null;
        const parentId = typeof obj.parentId === 'string' && obj.parentId ? obj.parentId : null;
        return { type: 'reply', postId: obj.postId, parentId, returnPath, ts: obj.ts };
      }
      case 'follow': {
        if (!isFollowTarget(obj.target) || typeof obj.targetId !== 'string' || !obj.targetId) return null;
        const action: Extract<PendingAuthAction, { type: 'follow' }> = {
          type: 'follow',
          target: obj.target,
          targetId: obj.targetId,
          returnPath,
          ts: obj.ts,
        };
        if (typeof obj.name === 'string' && obj.name) action.name = obj.name;
        return action;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

function buildPendingAction(input: PendingAuthActionInput): PendingAuthAction {
  const returnPath = normalizeReturnPath(input.returnPath);
  const ts = Date.now();
  switch (input.type) {
    case 'upvote':
      return { type: 'upvote', postId: input.postId, returnPath, ts };
    case 'post': {
      const action: Extract<PendingAuthAction, { type: 'post' }> = { type: 'post', returnPath, ts };
      if (input.board) action.board = input.board;
      if (input.hub) action.hub = input.hub;
      if (input.title) action.title = input.title;
      return action;
    }
    case 'reply':
      return { type: 'reply', postId: input.postId, parentId: input.parentId ?? null, returnPath, ts };
    case 'follow': {
      const action: Extract<PendingAuthAction, { type: 'follow' }> = {
        type: 'follow',
        target: input.target,
        targetId: input.targetId,
        returnPath,
        ts,
      };
      if (input.name) action.name = input.name;
      return action;
    }
  }
}

export function savePendingAuthAction(input: PendingAuthActionInput): PendingAuthAction | null {
  const action = buildPendingAction(input);
  try {
    window.localStorage.setItem(PENDING_AUTH_ACTION_KEY, JSON.stringify(action));
    return action;
  } catch {
    // Storage full or blocked: skip handoff persistence.
    return null;
  }
}

export function peekPendingAuthAction(): PendingAuthAction | null {
  try {
    const raw = window.localStorage.getItem(PENDING_AUTH_ACTION_KEY);
    if (!raw) return null;
    const parsed = parsePendingAuthAction(raw);
    if (!parsed) {
      window.localStorage.removeItem(PENDING_AUTH_ACTION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hasPendingAuthAction(): boolean {
  return peekPendingAuthAction() !== null;
}

export function clearPendingAuthAction(): void {
  try {
    window.localStorage.removeItem(PENDING_AUTH_ACTION_KEY);
  } catch {
    // ignore
  }
}

// ------------------------------------------------------------------ in-memory handoff signals

let onboardingDeferred = false;
let pendingReplyFocus: PendingReplyFocus | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Consume the stored pending action once. Marks onboarding skipped for this
 * visit so OnboardingDialog never pops up right after the action is restored.
 */
export function consumePendingAuthAction(): PendingAuthAction | null {
  const action = peekPendingAuthAction();
  if (!action) return null;
  clearPendingAuthAction();
  onboardingDeferred = true;
  emit();
  return action;
}

/** True when a pending action is waiting or was just restored, so onboarding should be skipped. */
export function useSkipOnboardingForPendingAction(): boolean {
  const deferred = useSyncExternalStore(
    subscribe,
    () => onboardingDeferred,
    () => false,
  );
  return deferred || hasPendingAuthAction();
}

export function setPendingReplyFocus(next: PendingReplyFocus | null): void {
  pendingReplyFocus = next;
  emit();
}

export function clearPendingReplyFocus(): void {
  if (pendingReplyFocus === null) return;
  pendingReplyFocus = null;
  emit();
}

export function usePendingReplyFocus(): PendingReplyFocus | null {
  return useSyncExternalStore(
    subscribe,
    () => pendingReplyFocus,
    () => null,
  );
}

/** Reset in-memory state between tests. */
export function resetPendingAuthState(): void {
  onboardingDeferred = false;
  pendingReplyFocus = null;
  emit();
}
