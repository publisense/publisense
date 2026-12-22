import { useCallback, useSyncExternalStore } from 'react';
import { MQ, useMediaQuery } from '../lib/useMediaQuery';

const NAV_KEY = 'publisense:nav-collapsed';
const navListeners = new Set<() => void>();
let drawerOpenState = false;

function notifyNav(): void {
  for (const fn of navListeners) fn();
}

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(NAV_KEY) === '1';
  } catch {
    return false;
  }
}

function subscribeNav(onStoreChange: () => void): () => void {
  navListeners.add(onStoreChange);
  return () => navListeners.delete(onStoreChange);
}

export function useNavCollapsed(drawerOnly = false) {
  const belowXl = useMediaQuery(MQ.xl);
  const manual = useSyncExternalStore(subscribeNav, readCollapsed, () => false);
  const drawerOpen = useSyncExternalStore(subscribeNav, () => drawerOpenState, () => false);

  const isDrawerMode = belowXl || drawerOnly;
  const collapsed = isDrawerMode ? !drawerOpen : manual;
  const overlay = isDrawerMode && drawerOpen;

  const closeOverlay = useCallback(() => {
    if (!drawerOpenState) return;
    drawerOpenState = false;
    notifyNav();
  }, []);

  const toggle = useCallback(() => {
    if (isDrawerMode) {
      drawerOpenState = !drawerOpenState;
      notifyNav();
      return;
    }
    try {
      const next = !readCollapsed();
      window.localStorage.setItem(NAV_KEY, next ? '1' : '0');
    } catch {
      /* ignore */
    }
    notifyNav();
  }, [isDrawerMode]);

  return { collapsed, isDrawerMode, overlay, toggle, closeOverlay };
}
