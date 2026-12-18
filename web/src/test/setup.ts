import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { resetPendingAuthState } from '../lib/pendingAuthAction';

// jsdom has no matchMedia; the theme and breakpoint hooks need one.
if (typeof window !== 'undefined' && !window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

afterEach(() => {
  cleanup();
  resetPendingAuthState();
  if (typeof window !== 'undefined') {
    window.localStorage.clear();
    window.sessionStorage.clear();
  }
  if (typeof document !== 'undefined') document.documentElement.removeAttribute('data-theme');
});
