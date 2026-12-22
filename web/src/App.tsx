import { lazy, Suspense, type ComponentType, type ReactElement } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { AppShell } from './shell/AppShell';
import { EXPLORE_PAGE, FOCUSED_PAGE, MANAGE_PAGE, MARKETING_PAGE, MESSAGES_PAGE, NO_RAIL_NARROW, SITE_PAGE, STAFF_PAGE } from './shell/layout';
import { HomePage } from './pages/HomePage';
import { NotFound } from './pages/NotFound';
import { RouteError } from './pages/RouteError';

function lazyRoute<T extends Record<string, unknown>, K extends keyof T>(
  load: () => Promise<T>,
  pick: K,
  fallback: ReactElement | null = null,
): ReactElement {
  const Component = lazy(() => load().then((m) => ({ default: m[pick] as ComponentType })));
  return (
    <Suspense fallback={fallback}>
      <Component />
    </Suspense>
  );
}

const bareFallback = <div className="min-h-dvh bg-page" />;

const DevKit = import.meta.env.DEV ? lazy(() => import('./pages/DevKit')) : null;

/**
 * FOUNDATION §9 route table. Real paths; the mockup's #hash routes do not carry over.
 * - `/` (HomePage) stays eager for instant hydration of the landing page; every other
 *   route is lazy-loaded in its own chunk so `/` never downloads admin, manage,
 *   messages, settings, or inner pages up front.
 * - Signed-out visitors see a consistent rail-less TopBar frame (with Feed & Categories
 *   links) across every app route — zero layout shift from `/` to boards, posts, or categories.
 * - Signed-in members get the left NavRail on browse routes (/, /feed, /categories,
 *   /c/:category, /search, /b/:board, /h/:hub, /post/:id, /u/:handle), /notifications,
 *   /messages/*, and /admin/*, while Manage, Settings, and 404 keep NavRail drawer-only.
 * - Standalone links (about, terms, privacy, password reset, unsubscribe) use SITE_PAGE.
 * - /teams (marketing landing for product teams) is lazy-loaded and draws its own chrome (MARKETING_PAGE).
 * - /contact (the sales form) is lazy-loaded in the same bare frame.
 */
export const routes = [
  {
    path: '/',
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, handle: EXPLORE_PAGE, element: <HomePage /> },
      { path: 'feed', element: lazyRoute(() => import('./pages/FeedPage'), 'FeedPage') },
      { path: 'categories', handle: EXPLORE_PAGE, element: lazyRoute(() => import('./pages/CategoriesPage'), 'CategoriesPage') },
      { path: 'c/:category', handle: EXPLORE_PAGE, element: lazyRoute(() => import('./pages/CategoryPage'), 'CategoryPage') },
      { path: 'search', element: lazyRoute(() => import('./pages/SearchPage'), 'SearchPage') },
      { path: 'b/:board', element: lazyRoute(() => import('./pages/BoardPage'), 'BoardPage') },
      { path: 'b/:board/manage', handle: MANAGE_PAGE, element: lazyRoute(() => import('./manage/ManagePage'), 'BoardManagePage') },
      { path: 'h/:hub', element: lazyRoute(() => import('./pages/HubPage'), 'HubPage') },
      { path: 'h/:hub/manage', handle: MANAGE_PAGE, element: lazyRoute(() => import('./manage/ManagePage'), 'HubManagePage') },
      { path: 'post/:id', element: lazyRoute(() => import('./pages/PostPage'), 'PostPage') },
      { path: 'u/:handle', element: lazyRoute(() => import('./pages/UserPage'), 'UserPage') },
      { path: 'notifications', handle: NO_RAIL_NARROW, element: lazyRoute(() => import('./pages/NotificationsPage'), 'NotificationsPage') },
      {
        path: 'messages',
        handle: MESSAGES_PAGE,
        element: lazyRoute(() => import('./pages/MessagesPage'), 'MessagesPage'),
        children: [
          { index: true, element: lazyRoute(() => import('./pages/MessagesPage'), 'NoConversationPage') },
          { path: 'to/:handle', element: lazyRoute(() => import('./pages/MessagesPage'), 'NewConversationPage') },
          { path: ':id', element: lazyRoute(() => import('./pages/MessagesPage'), 'ConversationPage') },
        ],
      },
      { path: 'settings', handle: FOCUSED_PAGE, element: lazyRoute(() => import('./pages/SettingsPage'), 'SettingsPage') },
      { path: 'about', handle: SITE_PAGE, element: lazyRoute(() => import('./pages/AboutPage'), 'AboutPage') },
      { path: 'privacy', handle: SITE_PAGE, element: lazyRoute(() => import('./pages/LegalPages'), 'PrivacyPage') },
      { path: 'terms', handle: SITE_PAGE, element: lazyRoute(() => import('./pages/LegalPages'), 'TermsPage') },
      { path: 'auth/reset', handle: SITE_PAGE, element: lazyRoute(() => import('./pages/AuthResetPage'), 'AuthResetPage') },
      { path: 'unsubscribe', handle: SITE_PAGE, element: lazyRoute(() => import('./pages/UnsubscribePage'), 'UnsubscribePage') },
      { path: 'teams', handle: MARKETING_PAGE, element: lazyRoute(() => import('./teams/TeamsPage'), 'default', bareFallback) },
      { path: 'contact', handle: MARKETING_PAGE, element: lazyRoute(() => import('./teams/ContactPage'), 'default', bareFallback) },
      // Staff Command Centre: NavRail (with AdminSections), no right rail, wide content column.
      {
        path: 'admin',
        handle: STAFF_PAGE,
        children: [
          { index: true, element: lazyRoute(() => import('./pages/AdminPages'), 'AdminOverviewPage') },
          { path: 'products', element: lazyRoute(() => import('./pages/AdminPages'), 'AdminProductsPage') },
          { path: 'companies', element: lazyRoute(() => import('./pages/AdminPages'), 'AdminCompaniesPage') },
          { path: 'reports', element: lazyRoute(() => import('./pages/AdminPages'), 'AdminReportsPage') },
          { path: 'disputes', element: lazyRoute(() => import('./pages/AdminPages'), 'AdminDisputesPage') },
          { path: 'team', element: lazyRoute(() => import('./pages/AdminPages'), 'AdminTeamPage') },
        ],
      },
      { path: '*', handle: FOCUSED_PAGE, element: <NotFound /> },
    ],
  },
  ...(DevKit
    ? [
        {
          path: '/dev/kit',
          errorElement: <RouteError />,
          element: (
            <Suspense fallback={null}>
              <DevKit />
            </Suspense>
          ),
        },
      ]
    : []),
];

let browserRouter: ReturnType<typeof createBrowserRouter> | null = null;

export function App() {
  browserRouter ??= createBrowserRouter(routes);
  return <RouterProvider router={browserRouter} />;
}
