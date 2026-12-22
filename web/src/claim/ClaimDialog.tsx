import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { recordEvent } from '../api/analytics';
import { useViewer } from '../lib/viewer';

const CLAIM_INTENT_KEY = 'publisense:claim-intent';
const CLAIM_INTENT_TTL_MS = 60 * 60 * 1000;

export function clearClaimIntent() {
  try { localStorage.removeItem(CLAIM_INTENT_KEY); } catch { /* ignore */ }
}

function readClaimIntent(): ClaimOptions | null {
  try {
    const raw = localStorage.getItem(CLAIM_INTENT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { board?: unknown; hub?: unknown; at?: unknown };
    if (typeof v.at !== 'number' || Date.now() - v.at > CLAIM_INTENT_TTL_MS) {
      clearClaimIntent();
      return null;
    }
    return {
      board: typeof v.board === 'string' ? v.board : undefined,
      hub: typeof v.hub === 'string' ? v.hub : undefined,
      resume: true,
    };
  } catch {
    return null;
  }
}

/**
 * ClaimFlow (FOUNDATION §5, §7 Claim): unclaimed → verifying (work-email code or
 * DNS TXT) → claimed, then "Claim all of {hub}?" when the hub's domain is proved,
 * then add teammates. On a board that is already claimed: "Request to join the
 * team" or "Report the wrong owner", both proved by the same work-email code.
 * Signed-out visitors can open the dialog to pick a product, read what claiming
 * unlocks and how verification works, then create an account or sign in without
 * losing their place. Wording and steps follow the mockup's claim modal.
 */
export interface ClaimOptions {
  /** Board slug. Omit to start with the general claim explanation. */
  board?: string;
  /** Hub slug, for "Work here?" on a claimed hub. */
  hub?: string;
  /** Jump straight to the DNS step (the board header's "Claim pending · check DNS"). */
  dns?: boolean;
  /** Signed-in visitor continuing after sign-up: skip the explanation and go to the next step. */
  resume?: boolean;
}

interface ClaimCtx {
  openClaim: (opts?: ClaimOptions) => void;
}

const ClaimContext = createContext<ClaimCtx | null>(null);

const LazyClaimDialogBody = lazy(() => import('./ClaimDialogBody').then((m) => ({ default: m.ClaimDialogBody })));

export function ClaimProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; opts: ClaimOptions; key: number }>({ open: false, opts: {}, key: 0 });
  const opener = useRef<HTMLElement | null>(null);
  const openClaim = useCallback((opts?: ClaimOptions) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const clean: ClaimOptions = opts && typeof opts === 'object' && !('nativeEvent' in opts) ? { board: opts.board, hub: opts.hub, dns: opts.dns, resume: opts.resume } : {};
    recordEvent('claim_open');
    setState((s) => ({ open: true, opts: clean, key: s.key + 1 }));
  }, []);
  const close = useCallback(() => {
    setState((s) => ({ ...s, open: false }));
    // Auth temporarily unmounts the panel; retain the original trigger across it.
    queueMicrotask(() => { if (opener.current?.isConnected) opener.current.focus(); });
  }, []);
  const value = useMemo(() => ({ openClaim }), [openClaim]);
  const { viewer } = useViewer();
  const resumed = useRef(false);
  // Back from the confirmation email: pick the claim up where the visitor left it.
  useEffect(() => {
    if (!viewer || resumed.current) return;
    resumed.current = true;
    const intent = readClaimIntent();
    if (!intent) return;
    clearClaimIntent();
    setState((s) => (s.open ? s : { open: true, opts: intent, key: s.key + 1 }));
  }, [viewer]);
  return (
    <ClaimContext.Provider value={value}>
      {children}
      {state.open ? (
        <Suspense fallback={null}>
          <LazyClaimDialogBody key={state.key} opts={state.opts} onClose={close} />
        </Suspense>
      ) : null}
    </ClaimContext.Provider>
  );
}

export function useClaim(): ClaimCtx {
  const ctx = useContext(ClaimContext);
  if (!ctx) throw new Error('useClaim must be used inside <ClaimProvider>');
  return ctx;
}
