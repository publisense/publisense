import { Link } from 'react-router';
import { cx } from '../lib/cx';
import { BrandSymbol } from './BrandMark';

type FooterLink = { label: string; to: string };

const FOOTER_COLUMNS: Array<{ title: string; links: FooterLink[] }> = [
  {
    title: 'Product',
    links: [
      { label: 'Feed', to: '/feed' },
      { label: 'Categories', to: '/categories' },
      { label: 'Search', to: '/search' },
    ],
  },
  {
    title: 'Teams',
    links: [
      { label: 'Claim a board', to: '/teams' },
      { label: 'Pricing', to: '/teams#pricing' },
      { label: 'Contact sales', to: '/contact' },
    ],
  },
  {
    title: 'Company',
    links: [{ label: 'About', to: '/about' }],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Terms', to: '/terms' },
      { label: 'Privacy', to: '/privacy' },
    ],
  },
];

/**
 * The page frame the footer sits in, so its edges line up with that page's content:
 * - `wide`: app pages on the wide column (AppShell, `max-w-wide` inside `px-6`).
 * - `narrow`: app pages on the reading column (AppShell, `max-w-content` inside `px-6`).
 * - `site`: `chrome: 'site'` pages (AppShell, `max-w-content` inside `px-7`).
 * - `landing`: /teams and /contact (`max-w-landing` with `px-7` inside it).
 */
export type SiteFooterWidth = 'wide' | 'narrow' | 'site' | 'landing';

const FRAME: Record<SiteFooterWidth, { outer: string; inner: string }> = {
  wide: { outer: 'px-6 max-sm:px-3', inner: 'max-w-wide' },
  narrow: { outer: 'px-6 max-sm:px-3', inner: 'max-w-content' },
  site: { outer: 'px-7 max-sm:px-3', inner: 'max-w-content' },
  landing: { outer: '', inner: 'max-w-landing px-7 max-sm:px-4' },
};

const FOOTER_LINK = 'text-base text-ink-secondary no-underline transition-colors duration-120 hover:text-brand max-sm:flex max-sm:min-h-tap max-sm:items-center';

/**
 * The one site footer (brand, Product, Teams, Company, Legal, © and X), under app pages
 * without a right rail, the `chrome: 'site'` pages, /teams and /contact. Pages with the
 * right rail carry LegalLinks there instead; Messages (fill) has no footer.
 */
export function SiteFooter({ width = 'wide' }: { width?: SiteFooterWidth }) {
  const frame = FRAME[width];
  // The reading column is too narrow for brand + four columns on one row: brand sits above them.
  const roomy = width === 'wide' || width === 'landing';
  return (
    <footer aria-label="Site footer" className={cx('border-t border-line', frame.outer)}>
      <div className={cx('mx-auto w-full', frame.inner)}>
        <div className={cx('grid gap-7 pt-9 pb-7 max-sm:grid-cols-2 max-sm:gap-5', roomy ? 'grid-cols-6 max-lg:grid-cols-4' : 'grid-cols-4')}>
          <div className={cx('max-sm:col-span-2', roomy ? 'col-span-2 max-lg:col-span-4' : 'col-span-4')}>
            <Link to="/" aria-label="Publisense home" className="inline-flex items-center gap-2 text-lg font-semibold text-ink no-underline max-sm:min-h-tap">
              <BrandSymbol />
              <span>Publisense</span>
            </Link>
            <p className="m-0 mt-3 max-w-footer-blurb text-base text-ink-secondary">Public feedback boards for the products you use.</p>
          </div>
          {FOOTER_COLUMNS.map((col) => (
            <nav key={col.title} aria-label={`${col.title} links`} className="flex flex-col gap-3 max-sm:gap-0">
              <span className="mb-1 text-sm font-medium text-ink">{col.title}</span>
              {col.links.map((l) =>
                // An in-page anchor is a plain link, so the browser scrolls to it (a router Link does not).
                l.to.includes('#') ? (
                  <a key={l.label} href={l.to} className={FOOTER_LINK}>
                    {l.label}
                  </a>
                ) : (
                  <Link key={l.label} to={l.to} className={FOOTER_LINK}>
                    {l.label}
                  </Link>
                ),
              )}
            </nav>
          ))}
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-line pt-5 pb-7 text-sm text-ink-muted">
          <span>© 2026 Publisense</span>
          <a
            href="https://x.com/publisensehq"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Publisense on X (@publisensehq)"
            className="inline-flex size-8 items-center justify-center rounded-md border border-line text-ink-secondary transition-colors duration-120 hover:bg-subtle hover:text-ink max-sm:size-tap"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
          </a>
        </div>
      </div>
    </footer>
  );
}
