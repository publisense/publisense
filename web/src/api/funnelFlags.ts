/*
 * Per-visit sign-in funnel flags (sessionStorage, so they last for this tab only).
 *
 * Kept free of imports so the Supabase client (api/supabase.ts) can mark an
 * OAuth or email-link return without a circular import through analytics.
 * The events themselves are sent from api/funnel.ts.
 */

export const FUNNEL_KEYS = {
  /** 'human' has been sent for this visit. */
  human: 'publisense.funnel.human',
  /** The sign-in dialog was opened or a sign-in was started in this visit. */
  signInPending: 'publisense.funnel.signin',
  /** This page load came back from an OAuth or email sign-in link. */
  authReturn: 'publisense.funnel.authReturn',
  /** 'sign_in_completed' has been sent for this visit. */
  signInDone: 'publisense.funnel.signinDone',
} as const;

const memory = new Map<string, string>();

export function readFlag(key: string): boolean {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) return window.sessionStorage.getItem(key) === '1';
  } catch {
    /* blocked storage: fall back to memory */
  }
  return memory.get(key) === '1';
}

export function setFlag(key: string, on = true): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (on) window.sessionStorage.setItem(key, '1');
      else window.sessionStorage.removeItem(key);
      return;
    }
  } catch {
    /* blocked storage: fall back to memory */
  }
  if (on) memory.set(key, '1');
  else memory.delete(key);
}

/** Called from the Supabase client when the URL carries a session from an OAuth or email link. */
export function markAuthReturn(): void {
  setFlag(FUNNEL_KEYS.authReturn);
}

/** Test helper: forget every funnel flag. */
export function resetFunnelFlags(): void {
  for (const key of Object.values(FUNNEL_KEYS)) setFlag(key, false);
  memory.clear();
}
