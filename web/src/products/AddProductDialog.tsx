import { createContext, lazy, Suspense, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { cx } from '../lib/cx';
import { useViewer } from '../lib/viewer';
import { useAuthDialog } from '../shell/auth';

/**
 * Add a product (0024). Paste a link (a product website or a GitHub repo); the name,
 * one-line description and logo fill in from it; pick a category.
 *
 * The provider sits above the composer (which offers "Add a product"); the dialog
 * itself renders through <AddProductHost/>, inside the composer and claim providers,
 * because after submit it opens the composer and may offer the claim flow.
 */
export interface AddProductOptions {
  /** Prefill: a link or a name (search's "Can't find it? Add it"). */
  prefill?: string;
}

interface AddProductCtx {
  openAddProduct: (opts?: AddProductOptions) => void;
}

interface HostState {
  open: boolean;
  opts: AddProductOptions;
  key: number;
  close: () => void;
}

const AddProductContext = createContext<(AddProductCtx & { host: HostState }) | null>(null);

const LazyAddProductDialogBody = lazy(() =>
  import('./AddProductDialogBody').then((m) => ({ default: m.AddProductDialogBody })),
);

export function AddProductProvider({ children }: { children: ReactNode }) {
  const { viewer } = useViewer();
  const { openAuth } = useAuthDialog();
  const [state, setState] = useState<{ open: boolean; opts: AddProductOptions; key: number }>({ open: false, opts: {}, key: 0 });
  const openAddProduct = useCallback(
    (opts?: AddProductOptions) => {
      if (!viewer) {
        openAuth('signup', 'add a product');
        return;
      }
      const clean: AddProductOptions = opts && typeof opts === 'object' && !('nativeEvent' in opts) ? { prefill: opts.prefill } : {};
      setState((s) => ({ open: true, opts: clean, key: s.key + 1 }));
    },
    [viewer, openAuth],
  );
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  const value = useMemo(() => ({ openAddProduct, host: { ...state, close } }), [openAddProduct, state, close]);
  return <AddProductContext.Provider value={value}>{children}</AddProductContext.Provider>;
}

/** `openAddProduct`, or null outside the app shell (entry points then hide themselves). */
export function useAddProduct(): AddProductCtx | null {
  const ctx = useContext(AddProductContext);
  return ctx ? { openAddProduct: ctx.openAddProduct } : null;
}

export function AddProductHost() {
  const ctx = useContext(AddProductContext);
  if (!ctx || !ctx.host.open) return null;
  return (
    <Suspense fallback={null}>
      <LazyAddProductDialogBody key={ctx.host.key} opts={ctx.host.opts} onClose={ctx.host.close} />
    </Suspense>
  );
}

/** "Can't find it? Add it" link-button used by search, the composer and Explore. */
export function AddProductLink({ prefill, children = 'Add it', className }: { prefill?: string; children?: ReactNode; className?: string }) {
  const ctx = useAddProduct();
  if (!ctx) return null;
  return (
    <button
      type="button"
      onClick={() => ctx.openAddProduct(prefill ? { prefill } : undefined)}
      className={cx('border-0 bg-transparent p-0 font-semibold text-brand underline-offset-3 hover:underline', className)}
    >
      {children}
    </button>
  );
}
