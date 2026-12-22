import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import type { RouteObject } from 'react-router';
import { routes } from './App';
import { AboutPage } from './pages/AboutPage';
import TeamsPage from './teams/TeamsPage';
import ContactPage from './teams/ContactPage';
import {
  BOOTSTRAP_SCRIPT_ID,
  fetchHomeBootstrap,
  seedHomeQueryCache,
  serializeHomeBootstrap,
  type HomeBootstrap,
} from './home/homeBootstrap';
import { ThemeProvider } from './lib/ThemeProvider';
import { StaticViewerProvider } from './lib/viewer';
import { ToastProvider } from './ui';

/**
 * Build-time static prerenderer for crawlable public routes (`/`, `/about`, `/teams`, `/contact`).
 * Uses `renderToStaticMarkup` with a signed-out `StaticViewerProvider` so search
 * engines, AI crawlers, screenshotters, and non-JS clients receive complete semantic HTML
 * immediately. When Supabase public config is available at build time, `/` also prerenders
 * with live public data and embeds a dehydrated TanStack Query snapshot for zero-flash hydration.
 */
// The live app code-splits routes behind React.lazy, which static markup can't wait for.
// The prerender swaps in eager copies for prerendered pages so crawlers get full HTML.
const EAGER: Record<string, () => ReactElement> = {
  about: () => <AboutPage />,
  teams: () => <TeamsPage />,
  contact: () => <ContactPage />,
};

function eagerRoutes(list: RouteObject[]): RouteObject[] {
  return list.map((r) => {
    const swap = r.path ? EAGER[r.path] : undefined;
    const next = (swap ? { ...r, element: swap() } : { ...r }) as RouteObject;
    if (r.children) (next as { children?: RouteObject[] }).children = eagerRoutes(r.children);
    return next;
  });
}

const PRERENDER_ROUTES = eagerRoutes(routes);

export async function renderRoute(path: string, options?: { bootstrap?: HomeBootstrap | null }): Promise<string> {
  const handler = createStaticHandler(PRERENDER_ROUTES);
  const context = await handler.query(new Request(`https://publisense.app${path}`));
  if (context instanceof Response) {
    throw new Error(`Prerender route ${path} returned redirect/response ${context.status}`);
  }
  const router = createStaticRouter(handler.dataRoutes, context);
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        enabled: false,
      },
    },
  });
  if (options?.bootstrap) {
    seedHomeQueryCache(client, options.bootstrap);
  }

  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <StaticViewerProvider initial={null}>
          <ToastProvider>
            <StaticRouterProvider router={router} context={context} />
          </ToastProvider>
        </StaticViewerProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

/**
 * Render `/` with live public data when Supabase config is present at build time.
 * Falls back cleanly to static shell markup if unconfigured or unreachable.
 */
export async function renderHome(): Promise<{ markup: string; bootstrapScript: string; live: boolean }> {
  const bootstrap = await fetchHomeBootstrap();
  const markup = await renderRoute('/', { bootstrap });
  const bootstrapScript = bootstrap
    ? `<script id="${BOOTSTRAP_SCRIPT_ID}" type="application/json">${serializeHomeBootstrap(bootstrap)}</script>`
    : '';
  return { markup, bootstrapScript, live: Boolean(bootstrap) };
}
