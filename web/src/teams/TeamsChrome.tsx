import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router';
import { cx } from '../lib/cx';
import { useViewer } from '../lib/viewer';
import { HeaderFrame, headerNavLink } from '../shell/HeaderFrame';
import { useAuthDialog } from '../shell/auth';
import { IconButton } from '../ui';
import { useScrolledPast } from './motion';

/* Top bar and button styles shared by /teams and /contact (the footer is shell/SiteFooter). */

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
