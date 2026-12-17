import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router';
import type { RouteObject } from 'react-router';
import { routes } from './App';
import TeamsPage from './teams/TeamsPage';
import ContactPage from './teams/ContactPage';
import { ThemeProvider } from './lib/ThemeProvider';
import { StaticViewerProvider } from './lib/viewer';
import { ToastProvider } from './ui';

/**
 * Build-time static prerenderer for crawlable public routes (`/` and `/about`).
 * Uses `renderToStaticMarkup` with a signed-out `StaticViewerProvider` so search
 * engines, AI crawlers, and non-JS clients receive real semantic HTML immediately.
 * In the browser, `src/main.tsx` mounts the live SPA via `createRoot`.
 */
// The live app code-splits /teams and /contact behind React.lazy, which static
// markup can't wait for. The prerender swaps in eager copies so crawlers get the
// full page.
const EAGER: Record<string, () => ReactElement> = {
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

export async function renderRoute(path: string): Promise<string> {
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
