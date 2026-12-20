import { recordEvent, recordEventBeforeLeaving } from './analytics';
import { FUNNEL_KEYS, readFlag, setFlag } from './funnelFlags';

/*
 * Honest sign-up funnel (migration 0080).
 *
 *   human              once per visit, on the first real interaction (pointerdown,
 *                      keydown, or a scroll that moved the page) at least
 *                      HUMAN_MIN_DWELL_MS after the page loaded. Never from load.
 *   sign_in_started    the visitor pressed Continue with Google or submitted the
 *                      email form (meta.method: 'google' | 'email').
 *   sign_in_completed  once per visit, when a signed-in viewer appears after the
 *                      sign-in dialog was opened or a sign-in started in this visit,
 *                      or after coming back from an OAuth or email sign-in link.
 *   guest_post_submit  a signed-out visitor pressed Post in the composer (their
 *                      draft is kept and the sign-in dialog opens).
 *
 * The Command Centre counts a visit only once it has sent 'human', so a burst of
 * scripted page loads (Dec 17) no longer inflates the funnel.
 */

export const HUMAN_MIN_DWELL_MS = 1000;

export type SignInMethod = 'google' | 'email';

export interface HumanSignalOptions {
  /** Minimum time on the page before an interaction counts. */
  minDwellMs?: number;
  /** Count only events the browser itself dispatched (event.isTrusted). Tests turn this off. */
  requireTrusted?: boolean;
  /** Clock, for tests. */
  now?: () => number;
}

/**
 * Listen for the first real interaction and send 'human' once for this visit.
 * Returns a cleanup that removes the listeners. Does nothing when this visit
 * has already been marked human.
 */
export function startHumanSignal(opts: HumanSignalOptions = {}): () => void {
  if (typeof window === 'undefined' || readFlag(FUNNEL_KEYS.human)) return () => {};
  const minDwell = opts.minDwellMs ?? HUMAN_MIN_DWELL_MS;
  const requireTrusted = opts.requireTrusted ?? true;
  const now = opts.now ?? (() => Date.now());
  const startedAt = now();
  let done = false;

  const stop = () => {
    window.removeEventListener('pointerdown', onInteract, true);
    window.removeEventListener('keydown', onInteract, true);
    window.removeEventListener('scroll', onScroll, true);
  };

  function count(e: Event) {
    if (done) return;
    if (requireTrusted && !e.isTrusted) return;
    if (now() - startedAt < minDwell) return;
    if (readFlag(FUNNEL_KEYS.human)) {
      done = true;
      stop();
      return;
    }
    done = true;
    setFlag(FUNNEL_KEYS.human);
    stop();
    recordEvent('human');
  }

  function onInteract(e: Event) {
    count(e);
  }

  function onScroll(e: Event) {
    const y = window.scrollY || document.documentElement?.scrollTop || 0;
    if (y > 0) count(e);
  }

  window.addEventListener('pointerdown', onInteract, { capture: true, passive: true });
  window.addEventListener('keydown', onInteract, { capture: true, passive: true });
  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return stop;
}

/** The sign-in dialog opened in this visit: a viewer appearing later counts as completed. */
export function markSignInOpened(): void {
  setFlag(FUNNEL_KEYS.signInPending);
}

/**
 * The visitor pressed Continue with Google or submitted the email form. Returns a
 * promise that resolves once the event is sent or after a short wait (null when
 * nothing is sent), so the Google redirect can await it without cutting the
 * request off. Never rejects.
 */
export function recordSignInStarted(method: SignInMethod): Promise<void> | null {
  setFlag(FUNNEL_KEYS.signInPending);
  return recordEventBeforeLeaving('sign_in_started', { meta: { method } });
}

/**
 * Call whenever the viewer changes. Sends 'sign_in_completed' once per visit when
 * a viewer is present after a sign-in was opened or started here, or after an
 * OAuth or email-link return. A visitor who was already signed in sends nothing.
 */
export function noteViewerForFunnel(viewerId: string | null | undefined): void {
  if (!viewerId) return;
  if (readFlag(FUNNEL_KEYS.signInDone)) return;
  if (!readFlag(FUNNEL_KEYS.signInPending) && !readFlag(FUNNEL_KEYS.authReturn)) return;
  setFlag(FUNNEL_KEYS.signInDone);
  setFlag(FUNNEL_KEYS.signInPending, false);
  setFlag(FUNNEL_KEYS.authReturn, false);
  recordEvent('sign_in_completed');
}

/** A signed-out visitor pressed Post in the composer. */
export function recordGuestPostSubmit(boardId?: string | null): void {
  recordEvent('guest_post_submit', { boardId: boardId ?? null });
}
