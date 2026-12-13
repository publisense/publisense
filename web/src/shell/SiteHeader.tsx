import { Link, NavLink } from 'react-router';
import { useViewer } from '../lib/viewer';
import { Button, Icon } from '../ui';
import { HeaderFrame, headerNavLink } from './HeaderFrame';
import { GuestMenu } from './GuestMenu';
import { useAuthDialog } from './auth';


/**
 * The website header for `chrome: 'site'` pages (shell/layout.ts), in place of
 * the app's nav rail, top bar and tab bar: brand home link, About · Terms · Privacy,
 * and Sign in (signed out) or a way back into the app (signed in).
 */
export function SiteHeader() {
  const { viewer, ready } = useViewer();
  const { openAuth } = useAuthDialog();

  return (
    <HeaderFrame
      hideWordmarkOnMobile
      nav={
        <nav aria-label="Legal links" className="ml-2 flex items-center gap-1">
          <NavLink to="/about" className={headerNavLink}>
            About
          </NavLink>
          <NavLink to="/terms" className={headerNavLink}>
            Terms
          </NavLink>
          <NavLink to="/privacy" className={headerNavLink}>
            Privacy
          </NavLink>
        </nav>
      }
      end={
        <>
          {viewer ? (
            <Link
              to="/"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-line-strong bg-card px-3 text-sm font-semibold whitespace-nowrap text-ink no-underline transition-colors duration-120 hover:bg-subtle"
            >
              <span className="max-sm:hidden">Back to Publisense</span>
              <span className="hidden max-sm:inline">Open app</span>
              <Icon name="chevron-right" size={14} strokeWidth={2} />
            </Link>
          ) : ready ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => openAuth('signin')}>
                Sign in
              </Button>
              <GuestMenu showLegal={false} />
            </>
          ) : null}
        </>
      }
    />
  );
}

/** The site frame's footer: the © line under the page (About · Terms · Privacy stay in SiteHeader). */
export function SiteFooter() {
  return (
    <footer aria-label="Site footer" className="border-t border-line">
      <p className="mx-auto my-0 w-full max-w-wide px-7 py-5 text-center text-xs text-ink-muted max-sm:px-3">© 2026 Publisense</p>
    </footer>
  );
}
