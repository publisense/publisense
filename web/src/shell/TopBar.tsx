import { lazy, Suspense, useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { useShortcut } from '../lib/useShortcut';
import { useViewer } from '../lib/viewer';
import { Button, Icon, Tooltip } from '../ui';
import { HeaderFrame, headerNavLink } from './HeaderFrame';
import { GuestMenu } from './GuestMenu';
import { useNavCollapsed } from './navState';
import { useAuthDialog } from './auth';
import { routeComposerScope, useComposer } from './composer';

const LazySearchWell = lazy(() => import('./SearchWell').then((m) => ({ default: m.SearchWell })));
const LazySignedInControls = lazy(() =>
  import('./SignedInTopBarControls').then((m) => ({ default: m.SignedInTopBarControls })),
);

/**
 * Full-width sticky TopBar seated above the main column (and optional NavRail on /admin).
 * - Left: optional Sidebar toggle + BrandSymbol + wordmark + Feed · Categories links.
 * - Center: SearchWell (omitted on `/` and `/search` where the page has its own top search bar).
 * - Right: Post feedback (C), Messages, Notifications, and UserMenu / Sign in.
 */
export function TopBar({ showNavToggle = true, drawerOnly = false }: { showNavToggle?: boolean; drawerOnly?: boolean } = {}) {
  const { pathname } = useLocation();
  const { viewer, ready } = useViewer();
  const { openAuth } = useAuthDialog();
  const { openComposer } = useComposer();
  const { collapsed, toggle } = useNavCollapsed(drawerOnly);

  const onPost = () => {
    openComposer(routeComposerScope(pathname));
  };
  useShortcut('c', onPost);
  useShortcut('[', toggle, { enabled: showNavToggle });

  // On `/` the page has its own search; signed out, the bar's search fades in once the hero search scrolls away.
  const pastHero = usePastHeroSearch(pathname === '/' && ready && !viewer);
  const showSearch = pathname !== '/search' && (pathname !== '/' || pastHero);

  return (
    <HeaderFrame
      lead={
        showNavToggle ? (
          <Tooltip content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} side="bottom" delay={0}>
            <button
              type="button"
              onClick={toggle}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              aria-keyshortcuts="["
              className="grid h-8 w-gutter shrink-0 place-items-center rounded-md border-0 bg-transparent text-ink-secondary transition-colors duration-120 hover:bg-subtle hover:text-ink focus-visible:opacity-100 max-sm:hidden"
            >
              <Icon name="sidebar" size={18} strokeWidth={1.75} />
            </button>
          </Tooltip>
        ) : null
      }
      nav={
        !showNavToggle ? (
          <nav aria-label="Primary" className="ml-2 flex items-center gap-1 max-sm:hidden">
            <NavLink to="/feed" className={headerNavLink}>
              Feed
            </NavLink>
            <NavLink to="/categories" className={headerNavLink}>
              Categories
            </NavLink>
            <NavLink to="/teams" className={headerNavLink}>
              For teams
            </NavLink>
          </nav>
        ) : null
      }
      center={
        showSearch ? (
          <Suspense fallback={null}>
            <LazySearchWell className="w-full min-w-0 max-w-dialog max-sm:hidden" triggerClassName="h-7 text-sm" />
          </Suspense>
        ) : null
      }
      end={
        <>
          <span className="contents max-sm:hidden">
            <Button size="sm" icon="plus" aria-label="Post feedback" onClick={onPost}>
              <span className="max-lg:hidden">Post feedback</span>
              <span className="hidden max-lg:inline">Post</span>
            </Button>
          </span>
          {viewer ? (
            <Suspense fallback={null}>
              <LazySignedInControls viewer={viewer} />
            </Suspense>
          ) : null}
          {!viewer && ready ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => openAuth('signin')}>
                Sign in
              </Button>
              <GuestMenu className="max-sm:hidden" />
            </>
          ) : null}
        </>
      }
    />
  );
}

/** True once `#hero-search-anchor` (the signed-out Home's hero search) has scrolled under the top bar. */
function usePastHeroSearch(enabled: boolean): boolean {
  const [past, setPast] = useState(false);
  useEffect(() => {
    setPast(false);
    if (!enabled || typeof IntersectionObserver !== 'function') return;
    const target = document.getElementById('hero-search-anchor');
    if (!target) return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setPast(!entry.isIntersecting);
      },
      { rootMargin: '-48px 0px 0px 0px', threshold: 0 },
    );
    io.observe(target);
    return () => io.disconnect();
  }, [enabled]);
  return enabled && past;
}
