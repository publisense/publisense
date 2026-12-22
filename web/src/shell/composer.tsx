import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { recordEvent, type SavedDraft } from '../api';
import { consumePendingComposerIntent } from '../lib/postDraft';
import { useViewer } from '../lib/viewer';

/**
 * The Composer (FOUNDATION §5): board picker (with a product picker when opened
 * from a hub), type, title with similar-post suggestions, details. Opened from
 * anywhere (nav CTA, tab bar, "C", board and hub headers, search). Signed out,
 * opening it asks for sign-in instead and resumes once signed in.
 */
export interface ComposerOptions {
  /** Preselect this board (slug). */
  board?: string;
  /** Offer this hub's boards as quick picks (slug). */
  hub?: string;
  /** Prefill the title (search's "Post about it"). */
  title?: string;
  /** Just added this board (Add a product): ask "What do you want to tell them?". */
  firstPost?: boolean;
  /** Offer "Is this your product? Claim it" (the adder's email is on the product's domain). */
  onClaim?: () => void;
  /** Staff: open on "From a source" (a seeded post with a link back, no author). */
  seed?: boolean;
  /** Open this saved draft (0061), picked from Drafts. */
  draft?: SavedDraft;
}

/** Infer board or hub prefill when the global Post feedback button is clicked on a board or hub route. */
export function routeComposerScope(pathname: string): Pick<ComposerOptions, 'board' | 'hub'> {
  const boardMatch = /^\/b\/([^/]+)/.exec(pathname);
  if (boardMatch?.[1]) {
    try {
      return { board: decodeURIComponent(boardMatch[1]) };
    } catch {
      return { board: boardMatch[1] };
    }
  }
  const hubMatch = /^\/h\/([^/]+)/.exec(pathname);
  if (hubMatch?.[1]) {
    try {
      return { hub: decodeURIComponent(hubMatch[1]) };
    } catch {
      return { hub: hubMatch[1] };
    }
  }
  return {};
}

interface ComposerCtx {
  openComposer: (opts?: ComposerOptions) => void;
  composerOpen: boolean;
}

const ComposerContext = createContext<ComposerCtx | null>(null);

const LazyComposerDialog = lazy(() => import('./ComposerDialog').then((m) => ({ default: m.ComposerDialog })));

export function ComposerProvider({ children }: { children: ReactNode }) {
  const { viewer } = useViewer();
  const [state, setState] = useState<{ open: boolean; opts: ComposerOptions; key: number }>({ open: false, opts: {}, key: 0 });
  const openComposer = useCallback(
    (opts?: ComposerOptions) => {
      // Guard against being handed a click event as `opts`.
      const clean: ComposerOptions =
        opts && typeof opts === 'object' && !('nativeEvent' in opts)
          ? { board: opts.board, hub: opts.hub, title: opts.title, firstPost: opts.firstPost, onClaim: opts.onClaim, seed: opts.seed, draft: opts.draft }
          : {};
      // Signed out, the composer still opens: visitors write first and sign in at Post.
      // Drafts, images and seeding stay signed-in only.
      if (!viewer) {
        delete clean.draft;
        delete clean.seed;
      }
      recordEvent('composer_open');
      setState((s) => ({ open: true, opts: clean, key: s.key + 1 }));
    },
    [viewer],
  );
  useEffect(() => {
    if (!viewer || state.open) return;
    const pending = consumePendingComposerIntent();
    if (!pending) return;
    recordEvent('composer_open');
    setState((s) => ({ open: true, opts: pending, key: s.key + 1 }));
  }, [viewer, state.open]);
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  // Picking a draft starts a fresh composer on it.
  const openDraft = useCallback((draft: SavedDraft) => setState((s) => ({ open: true, opts: { draft }, key: s.key + 1 })), []);
  const value = useMemo(() => ({ openComposer, composerOpen: state.open }), [openComposer, state.open]);
  return (
    <ComposerContext.Provider value={value}>
      {children}
      {state.open ? (
        <Suspense fallback={null}>
          <LazyComposerDialog key={state.key} opts={state.opts} onClose={close} onOpenDraft={openDraft} />
        </Suspense>
      ) : null}
    </ComposerContext.Provider>
  );
}

export function useComposer() {
  const ctx = useContext(ComposerContext);
  if (!ctx) throw new Error('useComposer must be used inside <ComposerProvider>');
  return ctx;
}

/** Optional composer handle for shell watchers that may be rendered in isolated tests. */
export function useOptionalComposer(): ComposerCtx | null {
  return useContext(ComposerContext);
}

/** True while the composer modal is open; safe outside <ComposerProvider> for isolated component tests. */
export function useComposerOpen(): boolean {
  return useContext(ComposerContext)?.composerOpen ?? false;
}
