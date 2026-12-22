import type { RootOptions } from 'react-dom/client';

type SentryModule = typeof import('./sentryBridge');

/**
 * Error monitoring. Inactive unless VITE_SENTRY_DSN is set at build time, so
 * local dev, tests and preview builds without the variable send nothing.
 * No PII: no IPs, cookies or request bodies; user identity is never attached.
 * Events go through our own /api/monitoring tunnel (same origin, so blockers
 * that drop *.sentry.io requests don't hide errors); it forwards only to this
 * project's DSN.
 *
 * Loaded dynamically so @sentry/react never blocks initial render or hydration.
 */
export const MONITORING_TUNNEL = '/api/monitoring';

const dsn = (import.meta.env.VITE_SENTRY_DSN as string | undefined)?.trim();

export const monitoringEnabled = Boolean(dsn);

let sentryMod: SentryModule | null = null;
let loadPromise: Promise<SentryModule | null> | null = null;
const pendingErrors: unknown[] = [];
const MAX_PENDING_ERRORS = 20;

async function loadSentry(): Promise<SentryModule | null> {
  if (!dsn) return null;
  if (sentryMod) return sentryMod;
  if (!loadPromise) {
    loadPromise = import('./sentryBridge')
      .then((mod) => {
        mod.init({
          dsn,
          tunnel: MONITORING_TUNNEL,
          environment: import.meta.env.MODE,
          tracesSampleRate: 0,
          // Noise from extensions and flaky networks, not our bugs.
          ignoreErrors: ['ResizeObserver loop', 'Non-Error promise rejection captured', /^Load failed$/, /Failed to fetch dynamically imported module/],
          denyUrls: [/^chrome-extension:\/\//, /^moz-extension:\/\//, /^safari-(web-)?extension:\/\//],
        });
        sentryMod = mod;
        while (pendingErrors.length > 0) {
          const err = pendingErrors.shift();
          mod.captureException(err);
        }
        return mod;
      })
      .catch(() => {
        loadPromise = null;
        return null;
      });
  }
  return loadPromise;
}

export async function initMonitoring(): Promise<void> {
  await loadSentry();
}

/** Load Sentry after initial paint so error reporting never delays first render. */
export function scheduleMonitoring(): void {
  if (!dsn || typeof window === 'undefined') return;
  const run = () => {
    void initMonitoring();
  };
  const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(run, { timeout: 2500 });
  } else {
    window.setTimeout(run, 1);
  }
}

/** Report a route or boundary error to Sentry when monitoring is enabled. */
export function reportError(error: unknown): void {
  if (!dsn) return;
  if (sentryMod) {
    sentryMod.captureException(error);
    return;
  }
  if (pendingErrors.length < MAX_PENDING_ERRORS) pendingErrors.push(error);
  void loadSentry();
}

/** Root options for createRoot: report React render errors when monitoring is on. */
export const rootErrorOptions: RootOptions = dsn
  ? {
      onUncaughtError: (error) => reportError(error),
      onCaughtError: (error) => reportError(error),
      onRecoverableError: (error) => reportError(error),
    }
  : {};
