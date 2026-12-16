import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cx } from '../lib/cx';
import { BrandSymbol } from './BrandMark';

/**
 * Link style for every top-bar nav (app, site and /teams), so links look and
 * behave the same wherever the bar is. NavLink passes `isActive`; plain anchors
 * call it with `{ isActive: false }`.
 */
export const headerNavLink = ({ isActive }: { isActive: boolean }) =>
  cx(
    'inline-flex h-7 items-center rounded-md px-2 text-sm font-medium whitespace-nowrap no-underline transition-colors duration-120 hover:bg-subtle hover:text-ink',
    isActive ? 'font-semibold text-ink' : 'text-ink-secondary',
  );

/**
 * The one top-bar frame shared by the app (TopBar), the website pages
 * (SiteHeader) and the /teams page: same height, padding, brand mark and
 * wordmark in the same spot, so moving between them never shifts the bar.
 * Each surface fills its own slots.
 *
 * - `lead`: before the brand (the app's sidebar toggle).
 * - `nav`: links right after the brand.
 * - `center`: centred between the sides (the app's search).
 * - `end`: right-aligned actions.
 * - `glass`: false draws the bar clear (no fill, no border), for a page that
 *   reveals it on scroll; the default is the frosted bar with its bottom border.
 */
export function HeaderFrame({
  lead,
  nav,
  center,
  end,
  glass = true,
  hideWordmarkOnMobile = false,
}: {
  lead?: ReactNode;
  nav?: ReactNode;
  center?: ReactNode;
  end?: ReactNode;
  glass?: boolean;
  hideWordmarkOnMobile?: boolean;
}) {
  return (
    <header
      className={cx(
        'sticky top-0 z-30 flex h-9 w-full shrink-0 items-center border-b px-3 transition-colors duration-200',
        glass ? 'border-line bg-glass backdrop-blur-md' : 'border-transparent bg-transparent',
      )}
    >
      <div className="flex w-full items-center gap-3 max-sm:gap-2">
        <span className="flex min-w-0 flex-1 items-center gap-1">
          {lead}
          <Link
            to="/"
            aria-label="Publisense home"
            className="flex h-8 shrink-0 items-center gap-2 overflow-hidden rounded-md px-1 text-ink no-underline"
          >
            <BrandSymbol />
            <span className={cx('text-lg font-bold whitespace-nowrap', hideWordmarkOnMobile && 'max-sm:hidden')}>Publisense</span>
          </Link>
          {nav}
        </span>
        {center}
        <span className="flex flex-1 items-center justify-end gap-2 pr-1 max-sm:gap-1">{end}</span>
      </div>
    </header>
  );
}
