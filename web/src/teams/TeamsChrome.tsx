import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router';
import { cx } from '../lib/cx';
import { useViewer } from '../lib/viewer';
import { BrandSymbol } from '../shell/BrandMark';
import { HeaderFrame, headerNavLink } from '../shell/HeaderFrame';
import { useAuthDialog } from '../shell/auth';
import { IconButton } from '../ui';
import { useScrolledPast } from './motion';

/* Top bar, footer and button styles shared by /teams and /contact. */

const BTN_BASE =
  'tm-btn inline-flex items-center justify-center gap-2 rounded-md border font-semibold whitespace-nowrap no-underline select-none';
export const BTN = {
  primary: `${BTN_BASE} border-transparent bg-brand text-on-brand hover:bg-brand-hover`,
  secondary: `${BTN_BASE} border-line-strong bg-card text-ink hover:bg-subtle`,
  ghost: `${BTN_BASE} border-transparent bg-transparent text-ink-secondary hover:bg-subtle hover:text-ink`,
} as const;
export const SIZE = { sm: 'h-7 px-3 text-sm', md: 'h-8 px-4 text-base', lg: 'h-9 px-6 text-md' } as const;
export type Size = keyof typeof SIZE;

export type Variant = keyof typeof BTN;

/** Top-bar account action: Sign in for visitors, a way back into the app once signed in. */
function SignInButton({ variant = 'ghost', size = 'md' }: { variant?: Variant; size?: Size }) {
  const { viewer, ready } = useViewer();
  const { openAuth } = useAuthDialog();
  if (!ready) return null;
  if (viewer) {
    return (
      <Link to="/" className={cx(BTN[variant], SIZE[size])}>
        Open Publisense
      </Link>
    );
  }
  return (
    <button type="button" onClick={() => openAuth('signin')} className={cx(BTN[variant], SIZE[size])}>
      Sign in
    </button>
  );
}

/** Top-bar sales action: the Enterprise contact form. */
function ContactSalesLink({ variant = 'primary', size = 'md' }: { variant?: Variant; size?: Size }) {
  return (
    <Link to="/contact" className={cx(BTN[variant], SIZE[size])}>
      Contact sales
    </Link>
  );
}

// ------------------------------------------------------------ nav

const NAV_LINKS: Array<{ hash: string; label: string }> = [
  { hash: '#how', label: 'How it works' },
  { hash: '#pricing', label: 'Pricing' },
  { hash: '#faq', label: 'FAQ' },
];

/** The /teams top bar, shared with /contact. `base` prefixes the in-page links ("/teams" off the page). */
export function TeamsNav({ base = '', showContact = true }: { base?: string; showContact?: boolean }) {
  const scrolled = useScrolledPast(20);
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const link = headerNavLink({ isActive: false });

  // Close on Escape, and when the screen grows past the mobile layout.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const mq = window.matchMedia('(min-width: 720px)');
    const onMq = () => mq.matches && setOpen(false);
    window.addEventListener('keydown', onKey);
    mq.addEventListener('change', onMq);
    return () => {
      window.removeEventListener('keydown', onKey);
      mq.removeEventListener('change', onMq);
    };
  }, [open]);

  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Close menu"
          tabIndex={-1}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-20 animate-fade-in border-0 bg-overlay md:hidden"
        />
      ) : null}
      {/* Sticky wrapper so the mobile menu always hangs right under the bar. */}
      <div className="sticky top-0 z-30">
        <HeaderFrame
          glass={scrolled || open}
          nav={
            <nav aria-label="On this page" className="ml-2 flex items-center gap-1 max-md:hidden">
              {NAV_LINKS.map((l) => (
                <a key={l.hash} href={base + l.hash} className={link}>
                  {l.label}
                </a>
              ))}
            </nav>
          }
          end={
            <>
              <span className="flex items-center gap-2 max-md:hidden">
                <SignInButton size="sm" />
                {showContact ? <ContactSalesLink size="sm" /> : null}
              </span>
              <span className="hidden max-md:inline-flex">
                <IconButton
                  icon={open ? 'close' : 'menu'}
                  label={open ? 'Close menu' : 'Open menu'}
                  aria-expanded={open}
                  aria-controls={menuId}
                  onClick={() => setOpen((o) => !o)}
                />
              </span>
            </>
          }
        />
        {open ? (
          <nav
            id={menuId}
            aria-label="Menu"
            className="absolute inset-x-0 top-full flex animate-fade-in flex-col gap-1 border-b border-line bg-page px-3 pt-2 pb-4 shadow-overlay md:hidden"
          >
            {NAV_LINKS.map((l) => (
              <a
                key={l.hash}
                href={base + l.hash}
                onClick={() => setOpen(false)}
                className="flex h-row items-center rounded-md px-3 text-md font-medium text-ink no-underline hover:bg-subtle"
              >
                {l.label}
              </a>
            ))}
            <span className="tm-menu-ctas mt-2 grid gap-2 border-t border-line px-1 pt-4" onClick={() => setOpen(false)}>
              {showContact ? <ContactSalesLink /> : null}
              <SignInButton variant="secondary" />
            </span>
          </nav>
        ) : null}
      </div>
    </>
  );
}

type FooterLink = { label: string; to?: string; href?: string };

const FOOTER_COLUMNS: Array<{ title: string; links: FooterLink[] }> = [
  {
    title: 'Product',
    links: [
      { label: 'How it works', href: '#how' },
      { label: 'Pricing', href: '#pricing' },
      { label: 'FAQ', href: '#faq' },
      { label: 'Open Publisense', to: '/' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', to: '/about' },
      { label: 'Contact sales', to: '/contact' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Terms', to: '/terms' },
      { label: 'Privacy', to: '/privacy' },
    ],
  },
];

const FOOTER_LINK = 'whitespace-nowrap text-base text-ink-secondary no-underline transition-colors duration-120 hover:text-ink';

/** The /teams footer, shared with /contact. */
export function TeamsFooter({ base = '' }: { base?: string }) {
  return (
    <footer aria-label="Site footer" className="border-t border-line">
      <div className="mx-auto flex w-full max-w-landing justify-between gap-8 px-7 py-10 max-md:flex-col max-sm:px-4 max-sm:py-8">
        <div className="flex flex-col items-start gap-4">
          <Link to="/" aria-label="Publisense home" className="flex items-center gap-2 text-ink no-underline">
            <BrandSymbol />
            <span className="text-lg font-bold">Publisense</span>
          </Link>
          <p className="m-0 max-w-footer-blurb text-base text-ink-secondary">Public feedback boards where users post, upvote, and hear back from your team.</p>
        </div>
        {/* Link columns hug the right edge, so the last one lines up with the X icon below. */}
        <div className="flex basis-3/5 justify-between gap-10 max-lg:basis-2/3 max-md:basis-auto max-md:gap-3">
        {FOOTER_COLUMNS.map((col) => (
          <nav key={col.title} aria-label={`${col.title} links`} className="flex flex-col gap-3">
            <span className="text-sm font-semibold text-ink">{col.title}</span>
            {col.links.map((l) =>
              l.to ? (
                <Link key={l.label} to={l.to} className={FOOTER_LINK}>
                  {l.label}
                </Link>
              ) : (
                <a
                  key={l.label}
                  href={l.href?.startsWith('#') ? base + l.href : l.href}
                  className={FOOTER_LINK}
                  {...(l.href?.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                >
                  {l.label}
                </a>
              ),
            )}
          </nav>
        ))}
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-landing items-center justify-between gap-4 px-7 py-4 text-sm text-ink-muted max-sm:px-4">
          <span>© 2026 Publisense</span>
          <a
            href="https://x.com/publisensehq"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Publisense on X"
            className="inline-flex size-8 items-center justify-center rounded-md border border-line text-ink-secondary transition-colors duration-120 hover:bg-subtle hover:text-ink"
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

