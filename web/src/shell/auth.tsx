import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { recordEvent } from '../api/analytics';
import { markSignInOpened, noteViewerForFunnel } from '../api/funnel';
import { clearPendingAuthAction, savePendingAuthAction, type PendingAuthActionInput } from '../lib/pendingAuthAction';
import { useViewer } from '../lib/viewer';
import type { AuthCloseReason, AuthMode } from './AuthDialog';

const LazyAuthDialog = lazy(() => import('./AuthDialog').then((m) => ({ default: m.AuthDialog })));

/**
 * Opens the AuthDialog from anywhere inside the shell: the sign-in buttons now,
 * and every gated action later through `useRequireAuth()`.
 */
export interface OpenAuthOptions {
  /**
   * Called when the visitor backs out (Esc, Close, outside click) before signing
   * in or finishing sign-up. Not called once a sign-up has sent its confirmation
   * email, and not called on a successful sign-in.
   */
  onCancel?: () => void;
  /**
   * Called when the visitor closes the confirm-email or reset-sent screen while
   * still signed out (pending actions stay saved for when they open the email link).
   */
  onPendingClose?: () => void;
  /** Action to remember across OAuth redirect or email confirmation and complete after sign-in. */
  pendingAction?: PendingAuthActionInput;
}

interface AuthCtx {
  authOpen: boolean;
  openAuth: (mode?: AuthMode, reason?: string, opts?: OpenAuthOptions) => void;
  closeAuth: () => void;
}

const AuthContext = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { viewer } = useViewer();
  const viewerId = viewer?.id ?? null;
  // Honest funnel (0080): a viewer appearing after sign-in was opened or started in this visit.
  useEffect(() => {
    noteViewerForFunnel(viewerId);
  }, [viewerId]);
  const locationRef = useRef(`${location.pathname}${location.search}`);
  locationRef.current = `${location.pathname}${location.search}`;

  const [state, setState] = useState<{ open: boolean; mode: AuthMode; reason?: string; key: number }>({
    open: false,
    mode: 'signin',
    key: 0,
  });
  const onCancel = useRef<(() => void) | null>(null);
  const onPendingClose = useRef<(() => void) | null>(null);
  const pendingAction = useRef<PendingAuthActionInput | null>(null);

  const persistPending = useCallback(() => {
    if (!pendingAction.current) return;
    savePendingAuthAction({
      ...pendingAction.current,
      returnPath: pendingAction.current.returnPath ?? locationRef.current,
    });
  }, []);

  const openAuth = useCallback((mode: AuthMode = 'signin', reason?: string, opts?: OpenAuthOptions) => {
    onCancel.current = opts?.onCancel ?? null;
    onPendingClose.current = opts?.onPendingClose ?? null;
    pendingAction.current = opts?.pendingAction
      ? { ...opts.pendingAction, returnPath: opts.pendingAction.returnPath ?? locationRef.current }
      : null;
    recordEvent('auth_open', { meta: { trigger: (reason || mode).slice(0, 40) } });
    markSignInOpened();
    setState((s) => ({ open: true, mode, reason, key: s.key + 1 }));
  }, []);

  const closeAuth = useCallback(() => {
    onCancel.current = null;
    onPendingClose.current = null;
    pendingAction.current = null;
    setState((s) => ({ ...s, open: false }));
  }, []);

  const onDialogClose = useCallback(
    (how: AuthCloseReason = 'done') => {
      const cancel = how === 'cancel' ? onCancel.current : null;
      const pendingClose = how === 'pending' ? onPendingClose.current : null;
      const hadPending = Boolean(pendingAction.current);
      closeAuth();
      if (how === 'cancel') {
        if (hadPending) clearPendingAuthAction();
        cancel?.();
      } else if (how === 'pending') {
        pendingClose?.();
      }
    },
    [closeAuth],
  );

  const value = useMemo(() => ({ authOpen: state.open, openAuth, closeAuth }), [state.open, openAuth, closeAuth]);
  return (
    <AuthContext.Provider value={value}>
      {children}
      {state.open ? (
        <Suspense fallback={null}>
          <LazyAuthDialog
            key={state.key}
            open={state.open}
            initialMode={state.mode}
            reason={state.reason}
            onBeforeSubmit={persistPending}
            onClose={onDialogClose}
          />
        </Suspense>
      ) : null}
    </AuthContext.Provider>
  );
}

export function useAuthDialog(): AuthCtx {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuthDialog must be used inside <AuthProvider>');
  return ctx;
}

/**
 * Gate an action on being signed in. Returns `require(reason, opts)`: true when the
 * viewer may go ahead, otherwise it opens the Create account dialog with action-specific
 * copy and returns false. The UI mirrors permissions; RLS is still the guard.
 */
export function useRequireAuth(): (reason?: string, opts?: OpenAuthOptions) => boolean {
  const { viewer } = useViewer();
  const { openAuth } = useAuthDialog();
  return useCallback(
    (reason?: string, opts?: OpenAuthOptions) => {
      if (viewer) return true;
      openAuth('signup', reason, opts);
      return false;
    },
    [viewer, openAuth],
  );
}
