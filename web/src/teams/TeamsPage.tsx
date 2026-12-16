import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useBoards } from '../api/boardHooks';
import { isLive, logoSrc, type Board } from '../api/boards';
import type { LeadPlan } from '../api/leads';
import { useClaim } from '../claim/ClaimDialog';
import { cx } from '../lib/cx';
import { usePageTitle } from '../lib/usePageTitle';
import { BrandSymbol } from '../shell/BrandMark';
import { HeaderFrame, headerNavLink } from '../shell/HeaderFrame';
import { useAuthDialog } from '../shell/auth';
import { useViewer } from '../lib/viewer';
import { Icon, IconButton, type IconName } from '../ui';
import { HeroDemo } from './HeroDemo';
import { EarlyAccessDialog } from './LeadForms';
import { ClaimMock, CompanyMock, ShipMock, SoloMock, StartupMock, TriageMock } from './mocks';
import { usePauseOffscreen, useReducedMotion, useReveal, useScrolledPast, useSpotlight } from './motion';
import './teams.css';

/*
 * /teams: marketing landing page for product teams. Lazy-loaded from App.tsx,
 * so this file, its mocks and teams.css ship in their own chunk.
 */

// ------------------------------------------------------------------ CTAs

const BTN_BASE =
  'tm-btn inline-flex items-center justify-center gap-2 rounded-md border font-semibold whitespace-nowrap no-underline select-none';
const BTN = {
  primary: `${BTN_BASE} border-transparent bg-brand text-on-brand hover:bg-brand-hover`,
  secondary: `${BTN_BASE} border-line-strong bg-card text-ink hover:bg-subtle`,
  ghost: `${BTN_BASE} border-transparent bg-transparent text-ink-secondary hover:bg-subtle hover:text-ink`,
} as const;
const SIZE = { sm: 'h-7 px-3 text-sm', md: 'h-8 px-4 text-base', lg: 'h-9 px-6 text-md' } as const;
type Size = keyof typeof SIZE;

type Variant = keyof typeof BTN;

/** "Claim your board": there is no claim route, so this opens the in-app claim flow (product picker). */
function ClaimButton({ variant = 'primary', size = 'md', children = 'Claim your board' }: { variant?: Variant; size?: Size; children?: ReactNode }) {
  const { openClaim } = useClaim();
  return (
    <button type="button" onClick={() => openClaim()} className={cx(BTN[variant], SIZE[size])}>
      {children}
      <span className="tm-arrow" aria-hidden="true">
        →
      </span>
    </button>
  );
}

/** "Find your product": the existing /search route. */
function FindLink({ variant = 'secondary', size = 'md', children = 'Find your product' }: { variant?: Variant; size?: Size; children?: ReactNode }) {
  return (
    <Link to="/search" className={cx(BTN[variant], SIZE[size])}>
      {children}
    </Link>
  );
}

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

/** "Request early access" (Team, Hub): opens the request dialog with the plan filled in. */
function EarlyAccessButton({ plan, children }: { plan: LeadPlan; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cx(BTN.secondary, SIZE.md)}>
        {children}
      </button>
      <EarlyAccessDialog open={open} plan={plan} onClose={() => setOpen(false)} />
    </>
  );
}

// --------------------------------------------------------------- helpers

function Section({ id, children, className, label }: { id?: string; children: ReactNode; className?: string; label?: string }) {
  return (
    <section id={id} aria-label={label} className={cx('mx-auto w-full max-w-landing px-7 py-10 max-sm:px-4 max-sm:py-7', className)}>
      {children}
    </section>
  );
}

function Heading({ children, sub, center = true, id }: { children: ReactNode; sub?: ReactNode; center?: boolean; id?: string }) {
  return (
    <div className={cx('tm-reveal mb-8 flex flex-col gap-3 max-sm:mb-6', center && 'items-center text-center')}>
      <h2 id={id} className="m-0 max-w-hero text-section font-bold text-ink">
        {children}
      </h2>
      {sub ? <p className="m-0 max-w-hero-lede text-lg text-ink-secondary">{sub}</p> : null}
    </div>
  );
}

// ------------------------------------------------------------ nav

const NAV_LINKS: Array<{ href: string; label: string }> = [
  { href: '#how', label: 'How it works' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#faq', label: 'FAQ' },
];

function TeamsNav() {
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
                <a key={l.href} href={l.href} className={link}>
                  {l.label}
                </a>
              ))}
            </nav>
          }
          end={
            <>
              <span className="flex items-center gap-2 max-md:hidden">
                <SignInButton size="sm" />
                <ContactSalesLink size="sm" />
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
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="flex h-row items-center rounded-md px-3 text-md font-medium text-ink no-underline hover:bg-subtle"
              >
                {l.label}
              </a>
            ))}
            <span className="tm-menu-ctas mt-2 grid gap-2 border-t border-line px-1 pt-4" onClick={() => setOpen(false)}>
              <ContactSalesLink />
              <SignInButton variant="secondary" />
            </span>
          </nav>
        ) : null}
      </div>
    </>
  );
}

// --------------------------------------------------------------- hero

function Hero() {
  const ref = usePauseOffscreen<HTMLElement>();
  return (
    <section ref={ref} aria-labelledby="teams-hero-title" className="tm-hero overflow-hidden">
      {/* Backdrop: faded grid, two slow brand glows and a little grain, as on /contact. Decorative only. */}
      <div className="tm-contact-grid tm-hero-backdrop" aria-hidden="true" />
      <div className="tm-glow tm-hero-glow-a" aria-hidden="true" />
      <div className="tm-glow tm-hero-glow-b" aria-hidden="true" />
      <div className="tm-grain" aria-hidden="true" />
      <div className="tm-hero-grid mx-auto w-full max-w-landing px-7 max-sm:px-4">
        <div className="flex flex-col items-start gap-5 text-left">
          <h1 id="teams-hero-title" className="tm-reveal m-0 text-hero font-bold text-ink">
            Your users are already talking. <span className="text-brand">Answer them in public.</span>
          </h1>
          <p className="tm-reveal tm-measure m-0 text-hero-lede text-ink-secondary" style={{ '--i': 1 } as CSSProperties}>
            Publisense gives every product a public feedback board where users post bugs and feature requests, upvote what matters, and watch
            your team take it from Under review to Shipped.
          </p>
          <div className="tm-reveal flex flex-wrap items-center gap-3" style={{ '--i': 2 } as CSSProperties}>
            <ClaimButton size="lg" />
            <FindLink size="lg" />
          </div>
          <p className="tm-reveal m-0 text-sm text-ink-muted" style={{ '--i': 3 } as CSSProperties}>
            Verify with your work email in about a minute. No install.
          </p>
        </div>
        <div className="tm-reveal w-full" style={{ '--i': 4 } as CSSProperties}>
          <HeroDemo />
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------- logo wall

/** Fewer live boards with logos than this and the wall stays on skeleton tiles. */
const LOGO_WALL_MIN = 6;
const LOGO_WALL_MAX = 24;

/** Live boards that have a logo, most active first (posts, then followers). Read only. */
export function pickLogoBoards(boards: Board[] | undefined): Board[] {
  return (boards ?? [])
    .filter((b) => isLive(b) && Boolean(b.logo_path))
    .sort((a, b) => b.post_count - a.post_count || b.follower_count - a.follower_count || a.name.localeCompare(b.name))
    .slice(0, LOGO_WALL_MAX);
}

function SkeletonTile() {
  return (
    <span className="tm-tile mx-2 flex shrink-0 items-center gap-2 rounded-md border border-line bg-subtle px-4">
      <span className="size-6 shrink-0 rounded-sm bg-elevated" />
      <span className="h-1 flex-1 rounded-pill bg-elevated" />
    </span>
  );
}

function BoardTile({ board, hidden }: { board: Board; hidden: boolean }) {
  const src = logoSrc(board);
  return (
    <Link
      to={`/b/${board.slug}`}
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      className="tm-tile mx-2 flex shrink-0 items-center gap-3 rounded-md border border-line bg-card px-4 text-sm font-semibold text-ink no-underline hover:border-line-strong hover:bg-subtle"
    >
      {src ? <img src={src} alt="" loading="lazy" decoding="async" className="size-6 shrink-0 rounded-sm object-contain" /> : null}
      <span className="truncate">{board.name}</span>
    </Link>
  );
}

function MarqueeRow({ boards, reverse = false }: { boards: Board[] | null; reverse?: boolean }) {
  // Two identical halves, so translating the track by -50% loops seamlessly. The second half
  // is a visual copy only: hidden from assistive tech and the tab order.
  const half = boards ? Math.max(1, Math.ceil(10 / boards.length)) : 0;
  const loop = boards ? Array.from({ length: half }, () => boards).flat() : [];
  return (
    <div className="tm-marquee py-2">
      <div className={cx('tm-track', reverse && 'is-reverse')}>
        {boards
          ? [...loop, ...loop].map((b, i) => <BoardTile key={`${b.id}-${i}`} board={b} hidden={i >= boards.length} />)
          : Array.from({ length: 20 }, (_, i) => <SkeletonTile key={i} />)}
      </div>
    </div>
  );
}

function LogoWall() {
  const ref = usePauseOffscreen<HTMLDivElement>();
  const { data } = useBoards();
  const picked = pickLogoBoards(data);
  const ready = picked.length >= LOGO_WALL_MIN;
  const mid = Math.ceil(picked.length / 2);
  const rows: [Board[] | null, Board[] | null] = ready ? [picked.slice(0, mid), picked.slice(mid)] : [null, null];
  return (
    <Section label="Boards already on Publisense" className="pt-7">
      <Heading sub="Boards for AI coding agents, dev tools and the apps people live in.">Boards already on Publisense</Heading>
      <div ref={ref} className="tm-reveal tm-fade-x" aria-hidden={ready ? undefined : true} aria-busy={ready ? undefined : true} data-testid="logo-wall">
        <MarqueeRow boards={rows[0]} />
        <MarqueeRow boards={rows[1]} reverse />
      </div>
    </Section>
  );
}

// ------------------------------------------------------- big idea

const BEATS: Array<{ title: string; body: string; icon: IconName }> = [
  { title: 'Heard.', body: 'Every bug and request gets a home, and duplicates get merged into one.', icon: 'messages' },
  { title: 'Ranked.', body: 'Upvotes show you what people want most, in plain numbers.', icon: 'arrow-up' },
  { title: 'Answered.', body: 'Status changes and team replies are public, and everyone who upvoted is notified.', icon: 'check-circle' },
];

function BigIdea({ spot }: { spot: ReturnType<typeof useSpotlight> }) {
  return (
    <Section label="Closing the loop">
      <Heading
        sub="Feedback forms go into a black hole. Forum threads get buried under 400 replies. Publisense gives every request a public status, a vote count and a team answer."
      >
        It&rsquo;s not about collecting feedback. It&rsquo;s about closing the loop.
      </Heading>
      <div className="grid grid-cols-3 gap-4 max-md:grid-cols-1">
        {BEATS.map((b, i) => (
          <div key={b.title} onPointerMove={spot} className="tm-reveal tm-spot rounded-lg border border-line bg-card p-6" style={{ '--i': i } as CSSProperties}>
            <span className="grid size-8 place-items-center rounded-md bg-brand-soft text-brand">
              <Icon name={b.icon} size={18} />
            </span>
            <h3 className="m-0 mt-4 text-lg font-semibold text-ink">{b.title}</h3>
            <p className="m-0 mt-2 text-base text-ink-secondary">{b.body}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

// ------------------------------------------- your board may already exist

function AlreadyExists() {
  const proof = [
    'Posts are attributed and linked to their source.',
    'Claim the board and the Verified team badge appears for everyone.',
    'Nothing posted before you arrived is lost. It becomes your backlog.',
  ];
  return (
    <Section label="Your board may already exist">
      <div className="grid grid-cols-2 items-center gap-9 rounded-lg border border-line bg-subtle p-9 max-md:grid-cols-1 max-md:p-6">
        <div className="tm-reveal flex flex-col gap-4">
          <h2 className="m-0 text-section font-bold text-ink">The conversation started without you. Join it.</h2>
          <p className="m-0 text-md text-ink-secondary">
            Publisense boards are open. Users can add any product and start posting before its team arrives. That means your board might already be
            full of real bugs, feature requests and upvotes, waiting for someone from your team to respond.
          </p>
          <div>
            <FindLink variant="primary">
              <Icon name="search" size={16} />
              Search for your product
            </FindLink>
          </div>
        </div>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {proof.map((line, i) => (
            <li key={line} className="tm-reveal flex items-start gap-3 rounded-md border border-line bg-card p-4 text-base text-ink" style={{ '--i': i + 1 } as CSSProperties}>
              <span className="mt-1 text-brand">
                <Icon name="check" size={16} />
              </span>
              {line}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

// ---------------------------------------------------- how it works

const STEPS: Array<{ title: string; body: string; mock: () => ReactNode }> = [
  {
    title: 'Claim your board.',
    body: "Verify with a work email on your product's domain, or a DNS record. Your board gets the Verified team badge.",
    mock: () => <ClaimMock />,
  },
  {
    title: 'Triage what’s waiting.',
    body: 'See open posts sorted by votes, filter bugs from feature requests, and set a status in one click.',
    mock: () => <TriageMock />,
  },
  {
    title: 'Ship and tell everyone.',
    body: 'Mark it Shipped and reply in your team voice, with your board’s name and logo. Every upvoter is notified, and your roadmap and changelog update themselves.',
    mock: () => <ShipMock />,
  },
];

function HowItWorks() {
  const [active, setActive] = useState(0);
  const stepRefs = useRef<Array<HTMLLIElement | null>>([]);
  const stackRef = useRef<HTMLDivElement | null>(null);
  const [stackH, setStackH] = useState(0);

  // The sticky panel holds at the vertical centre of the viewport, where the active
  // step is picked (rootMargin below), so it needs its own height to offset by.
  useEffect(() => {
    const el = stackRef.current;
    if (!el) return;
    const measure = () => setStackH(el.offsetHeight);
    measure();
    if (typeof window.ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (typeof window.IntersectionObserver !== 'function') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = stepRefs.current.indexOf(e.target as HTMLLIElement);
          if (i >= 0) setActive(i);
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    stepRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <Section id="how" label="How it works">
      <Heading>Claim, triage, ship. That&rsquo;s it.</Heading>
      <div className="grid grid-cols-2 gap-9 max-md:grid-cols-1">
        <div className="relative flex min-w-0 gap-5">
          <div className="relative w-1 shrink-0 rounded-pill bg-elevated max-md:hidden" aria-hidden="true">
            <div className="tm-progress-fill absolute inset-0 rounded-pill bg-brand" style={{ '--p': (active + 1) / STEPS.length } as CSSProperties} />
          </div>
          <ol className="m-0 flex min-w-0 flex-1 list-none flex-col p-0 max-md:gap-8">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                ref={(el) => {
                  stepRefs.current[i] = el;
                }}
                aria-current={active === i ? 'step' : undefined}
                className={cx('tm-step tm-steps-spacer flex min-w-0 flex-col justify-center gap-3', active === i && 'is-active')}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={cx(
                      'tm-step-dot grid size-7 shrink-0 place-items-center rounded-pill border font-mono text-sm font-semibold',
                      active === i ? 'border-transparent bg-brand text-on-brand' : 'border-line-strong bg-card text-ink-secondary',
                    )}
                  >
                    {i + 1}
                  </span>
                  <h3 className="m-0 text-xl font-semibold text-ink">{s.title}</h3>
                </span>
                <p className="m-0 text-md text-ink-secondary">{s.body}</p>
                {/* Stacked on mobile: each step carries its own panel. */}
                <div className="hidden min-w-0 max-md:block" aria-hidden="true">
                  {s.mock()}
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="max-md:hidden" aria-hidden="true">
          <div
            ref={stackRef}
            className="tm-panel-stack tm-panel-sticky"
            style={{ '--stack-h': `${stackH}px` } as CSSProperties}
          >
            {STEPS.map((s, i) => (
              <div key={s.title} className={cx('tm-xfade', active === i && 'is-on')}>
                {s.mock()}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="tm-reveal mx-auto mt-9 flex max-w-hero flex-col items-center gap-2 rounded-lg border border-line bg-subtle px-7 py-6 text-center max-sm:mt-7 max-sm:px-5">
        <p className="m-0 text-xl font-bold text-ink">No widget to install. No forum to moderate. Just answers.</p>
        <p className="m-0 text-base text-ink-secondary">Also included: private messages with the person who posted, and a Monday digest of what your users said.</p>
      </div>
    </Section>
  );
}

// ------------------------------------------------- benefit blocks

const BENEFITS: Array<{ title: string; body: string }> = [
  { title: 'Know what to build next.', body: 'Votes and volume rank every request. Stop guessing from the loudest Slack thread.' },
  {
    title: 'Turn critics into believers.',
    body: 'A public "Shipped" with a team reply does more for trust than any announcement. Users see that asking works.',
  },
  {
    title: 'Stop answering the same question twice.',
    body: 'One public post replaces fifty support tickets. Point people to the thread and let the status speak.',
  },
  { title: 'Ship and be seen shipping.', body: 'Every Shipped post is a mini launch, sent straight to the people who wanted it.' },
  { title: 'Keep your community in one place.', body: 'Not scattered across X replies, Reddit threads, Discord and a forum nobody checks.' },
];

function Arrow() {
  return <Icon name="chevron-down" size={20} className="justify-self-center text-ink-muted" />;
}

function Notice({ icon, title, note, dim = false }: { icon: IconName; title: string; note: string; dim?: boolean }) {
  return (
    <div className={cx('flex items-center gap-3 rounded-md border border-line bg-card px-4 py-3 text-base text-ink', dim && 'opacity-70')}>
      <span className="grid size-7 shrink-0 place-items-center rounded-sm bg-brand text-on-brand">
        <Icon name={icon} size={16} />
      </span>
      <span className="flex flex-col font-semibold">
        {title}
        <span className="text-sm font-normal text-ink-secondary">{note}</span>
      </span>
    </div>
  );
}

function Chips({ items, on }: { items: string[]; on?: string }) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {items.map((c) => (
        <span key={c} className={cx('rounded-pill border bg-card px-3 py-1 text-sm font-medium', c === on ? 'border-brand text-brand' : 'border-line text-ink-secondary')}>
          {c}
        </span>
      ))}
    </div>
  );
}

const RANKS = ['92%', '68%', '45%', '22%'];

const TICKETS = ['Does the app work offline?', 'Any plans for offline mode?', 'Offline support when?'];

/** One illustration per benefit, drawn from the same pieces as the hero card. */
const BENEFIT_PANELS: Array<() => ReactNode> = [
  () => (
    <>
      {RANKS.map((w, i) => (
        <div key={w} className={cx('flex items-center gap-3 rounded-md border border-line bg-card px-3 py-2 text-base', i === 3 && 'opacity-60')}>
          <b className="w-6 text-center font-bold text-ink">{i + 1}</b>
          <span className="h-2 flex-1 overflow-hidden rounded-sm bg-brand-soft">
            <i className="tm-bar block h-full rounded-sm bg-brand" style={{ '--w': w, '--i': i } as CSSProperties} />
          </span>
        </div>
      ))}
    </>
  ),
  () => (
    <>
      <Chips items={['Under review', 'Planned', 'In progress', 'Shipped']} on="Shipped" />
      <Notice icon="messages" title="Team replied" note="Official reply, Verified team" />
    </>
  ),
  () => (
    <>
      {TICKETS.map((t) => (
        <span key={t} className="tm-ticket">
          <Icon name="mail" size={14} />
          {t}
        </span>
      ))}
      <Arrow />
      <div className="flex w-full items-center gap-3 rounded-md border border-brand bg-card px-4 py-2 text-base text-ink">
        <span className="flex flex-col items-center text-xs font-bold leading-none text-ink">
          <Icon name="arrow-up" size={12} />
          186
        </span>
        <span className="flex-1 font-semibold">Offline mode for the mobile app</span>
        <span className="rounded-pill bg-brand-soft px-2 text-xs font-semibold text-brand">Planned</span>
      </div>
    </>
  ),
  () => (
    <>
      <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-card px-4 py-3 text-base">
        <span className="font-semibold text-ink">Offline mode for the mobile app</span>
        <span className="flex items-center gap-1 rounded-pill border border-line px-2 text-xs font-semibold text-success">
          <Icon name="check" size={12} />
          Shipped
        </span>
      </div>
      <Notice icon="mail" title="Sent to everyone who upvoted" note="By email and in the app" />
      <Notice icon="messages" title="Team reply attached" note="So they know what changed" dim />
    </>
  ),
  () => (
    <>
      <Chips items={['X replies', 'Reddit threads', 'Discord', 'Forum']} />
      <Arrow />
      <Chips items={['One Publisense board']} on="One Publisense board" />
    </>
  ),
];

function Benefits() {
  return (
    <Section label="Benefits">
      <div className="tm-bens">
        {BENEFITS.map((b, i) => (
          <div key={b.title} className="tm-reveal tm-ben">
            <div className="flex flex-col gap-3">
              <h3 className="m-0 text-2xl font-bold text-ink">{b.title}</h3>
              <p className="tm-measure m-0 text-lg text-ink-secondary">{b.body}</p>
            </div>
            <div className={cx('tm-ben-panel', i === 2 && 'is-stack')} aria-hidden="true">
              {BENEFIT_PANELS[i]?.()}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

// ------------------------------------------- teams of every size (tabs)

const SIZES: Array<{ tab: string; body: string; mock: () => ReactNode }> = [
  { tab: 'Solo makers', body: 'Claim in a minute and reply from your phone. Publisense works as an installable web app.', mock: () => <SoloMock /> },
  { tab: 'Startups', body: 'Share the board with your team, triage weekly, and use the roadmap as your public promise.', mock: () => <StartupMock /> },
  { tab: 'Multi-product', body: 'Group boards under a company hub, with teams and roles per board.', mock: () => <CompanyMock /> },
];

function SizeTabs() {
  const [active, setActive] = useState(0);
  const base = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const underline = useRef<HTMLSpanElement | null>(null);

  // Sliding underline: position it from the active tab with transform only.
  useEffect(() => {
    const place = () => {
      const tab = tabs.current[active];
      const line = underline.current;
      if (!tab || !line) return;
      line.style.setProperty('--tx', `${tab.offsetLeft}px`);
      line.style.setProperty('--tw', `${tab.offsetWidth}`);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [active]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? SIZES.length - 1 : (active + step + SIZES.length) % SIZES.length;
    setActive(next);
    tabs.current[next]?.focus();
  };

  return (
    <Section label="For teams of every size">
      <Heading>From your first user to your thousandth request</Heading>
      <div className="tm-reveal mx-auto flex max-w-content flex-col gap-6">
        <div role="tablist" aria-label="Team size" onKeyDown={onKey} className="relative flex justify-center gap-5 border-b border-line scrollbar-none max-sm:justify-start max-sm:gap-4 max-sm:overflow-x-auto">
          {SIZES.map((s, i) => (
            <button
              key={s.tab}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${i}`}
              aria-selected={active === i}
              aria-controls={`${base}-panel-${i}`}
              tabIndex={active === i ? 0 : -1}
              onClick={() => setActive(i)}
              className={cx(
                'border-0 bg-transparent px-1 pb-3 text-base font-semibold whitespace-nowrap transition-colors duration-120',
                active === i ? 'text-ink' : 'text-ink-muted hover:text-ink-secondary',
              )}
            >
              {s.tab}
            </button>
          ))}
          <span ref={underline} className="tm-underline" aria-hidden="true" />
        </div>
        <div className="tm-panel-stack">
          {SIZES.map((s, i) => (
            <div
              key={s.tab}
              role="tabpanel"
              id={`${base}-panel-${i}`}
              aria-labelledby={`${base}-tab-${i}`}
              inert={active !== i}
              aria-hidden={active !== i || undefined}
              className={cx('tm-xfade grid grid-cols-2 items-center gap-7 max-md:grid-cols-1', active === i && 'is-on')}
            >
              <p className="m-0 text-lg text-ink">
                <span className="font-semibold">{s.tab}:</span> <span className="text-ink-secondary">{s.body}</span>
              </p>
              <div aria-hidden="true">{s.mock()}</div>
            </div>
          ))}
        </div>
        <div className="flex justify-center">
          <a href="#pricing" className={cx(BTN.secondary, SIZE.md)}>
            See plans for larger teams
          </a>
        </div>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------- trust

function Trust({ spot }: { spot: ReturnType<typeof useSpotlight> }) {
  const items: Array<{ title: string; body: string; icon: IconName }> = [
    {
      title: 'Verified means verified.',
      body: 'Only people with a work email on your domain, or control of your DNS, can claim your board.',
      icon: 'shield',
    },
    {
      title: 'Your team, your rules.',
      body: 'Official replies stay editable only by current team members. Team access ends when someone leaves.',
      icon: 'users',
    },
    {
      title: 'Users stay in control.',
      body: 'Every email has a one-click unsubscribe. Export your data or delete your account anytime from Settings.',
      icon: 'user',
    },
    { title: 'Reasonable email.', body: 'Notifications are batched and capped, so nobody gets spammed.', icon: 'mail' },
  ];
  return (
    <Section label="Trust and privacy">
      <Heading>Open by design. Safe by default.</Heading>
      <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
        {items.map((it, i) => (
          <div key={it.title} onPointerMove={spot} className="tm-reveal tm-spot rounded-lg border border-line bg-card p-6" style={{ '--i': i % 2 } as CSSProperties}>
            <span className="flex items-center gap-3">
              <Icon name={it.icon} size={18} className="text-brand" />
              <h3 className="m-0 text-md font-semibold text-ink">{it.title}</h3>
            </span>
            <p className="m-0 mt-2 text-base text-ink-secondary">{it.body}</p>
          </div>
        ))}
      </div>
      <p className="tm-reveal mt-6 mb-0 text-center text-base text-ink-secondary">
        Read our{' '}
        <Link to="/privacy" className="tm-link font-semibold text-ink">
          Privacy Policy
        </Link>{' '}
        and{' '}
        <Link to="/terms" className="tm-link font-semibold text-ink">
          Terms of Service
        </Link>
        .
      </p>
    </Section>
  );
}

// ---------------------------------------------------------- pricing

type Billing = 'annual' | 'monthly';

type Feature = { text: string };

type Tier = {
  name: string;
  blurb: string;
  /** Price per billing period; Free and Enterprise do not change with the toggle. */
  price: Record<Billing, { amount: string; unit?: string }>;
  /** Hub's lead feature, emphasised above the list. */
  lead?: string;
  features: Feature[];
  /** claim opens the claim flow, early_access the request dialog for `plan`, contact links to /contact. */
  cta: { label: string; kind: 'claim' } | { label: string; kind: 'early_access'; plan: LeadPlan } | { label: string; kind: 'contact' };
};

/* Pricing v2 draft (Dec 12 2026). Amounts as agreed; may change before general availability. */
const TIERS: Tier[] = [
  {
    name: 'Free',
    blurb: 'For indie makers & early teams claiming their board.',
    price: { annual: { amount: '$0', unit: 'forever' }, monthly: { amount: '$0', unit: 'forever' } },
    features: [
      { text: 'Unlimited public posts, votes & end users' },
      { text: 'Up to 3 verified team seats' },
      { text: 'Domain claiming (email code or DNS TXT)' },
      { text: 'Official team replies & status updates' },
      { text: 'Public Roadmap & Changelog tabs' },
      { text: 'Batched voter notifications & digest' },
      { text: 'AI duplicate clustering' },
    ],
    cta: { label: 'Claim your board free', kind: 'claim' },
  },
  {
    name: 'Team',
    blurb: 'For product teams syncing feedback straight to engineering.',
    price: {
      annual: { amount: '$39', unit: '/mo per board, billed yearly' },
      monthly: { amount: '$49', unit: '/mo per board, billed monthly' },
    },
    features: [
      { text: 'Everything in Free' },
      { text: 'Unlimited team seats' },
      { text: 'Two-way GitHub Issues & Linear sync' },
      { text: 'Slack & custom webhooks' },
      { text: 'Custom domain & embeddable widget' },
      { text: 'MCP access for AI agents (read & write)' },
      { text: 'Private team notes' },
    ],
    cta: { label: 'Request early access', kind: 'early_access', plan: 'Team' },
  },
  {
    name: 'Hub',
    blurb: 'For multi-product companies & growing engineering orgs.',
    price: {
      annual: { amount: '$119', unit: '/mo per hub, billed yearly' },
      monthly: { amount: '$149', unit: '/mo per hub, billed monthly' },
    },
    lead: 'Cross-category demand benchmarks',
    features: [
      { text: 'Everything in Team' },
      { text: 'Up to 5 boards (+$25/mo per extra)' },
      { text: 'Multi-board Company Hub controls' },
      { text: 'CSV & API exports' },
    ],
    cta: { label: 'Request early access', kind: 'early_access', plan: 'Hub' },
  },
  {
    name: 'Enterprise',
    blurb: 'For large orgs with many products or security needs.',
    price: { annual: { amount: 'Custom' }, monthly: { amount: 'Custom' } },
    features: [
      { text: 'Everything in Hub' },
      { text: 'SAML/OIDC SSO, SCIM & role-based permissions' },
      { text: 'Audit logs' },
      { text: 'Custom SLA' },
      { text: 'Security & legal review' },
      { text: 'Migration help & dedicated support' },
    ],
    cta: { label: 'Contact sales', kind: 'contact' },
  },
];

function BillingToggle({ value, onChange }: { value: Billing; onChange: (b: Billing) => void }) {
  const opts: Array<{ id: Billing; label: string }> = [
    { id: 'annual', label: 'Annual' },
    { id: 'monthly', label: 'Monthly' },
  ];
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const next = value === 'annual' ? 'monthly' : 'annual';
    onChange(next);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-billing="${next}"]`)?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Billing period" onKeyDown={onKey} className="tm-billing inline-flex gap-1 rounded-pill border border-line bg-subtle p-1">
      {opts.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          data-billing={o.id}
          aria-checked={value === o.id}
          tabIndex={value === o.id ? 0 : -1}
          onClick={() => onChange(o.id)}
          className={cx(
            'h-7 rounded-pill border-0 px-4 text-sm font-semibold transition-colors duration-120',
            value === o.id ? 'bg-card text-ink' : 'bg-transparent text-ink-muted hover:text-ink-secondary',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function TierCard({ tier, billing, index, spot }: { tier: Tier; billing: Billing; index: number; spot: ReturnType<typeof useSpotlight> }) {
  const price = tier.price[billing];
  const titleId = useId();
  return (
    <li
      aria-labelledby={titleId}
      onPointerMove={spot}
      className="tm-reveal tm-spot flex flex-col gap-5 rounded-lg border border-line bg-card p-6"
      style={{ '--i': index } as CSSProperties}
    >
      <div className="flex flex-col gap-2">
        <h3 id={titleId} className="m-0 text-lg font-semibold text-ink">
          {tier.name}
        </h3>
        <p className="m-0 text-sm text-ink-secondary">{tier.blurb}</p>
      </div>
      <p className="m-0 flex flex-wrap items-baseline gap-x-2 gap-y-1" aria-live="polite">
        <span className="text-2xl font-bold text-ink">{price.amount}</span>
        {price.unit ? <span className="text-sm text-ink-muted">{price.unit}</span> : null}
      </p>
      {tier.cta.kind === 'claim' ? (
        <ClaimButton>{tier.cta.label}</ClaimButton>
      ) : tier.cta.kind === 'early_access' ? (
        <EarlyAccessButton plan={tier.cta.plan}>{tier.cta.label}</EarlyAccessButton>
      ) : (
        <Link to="/contact" className={cx(BTN.secondary, SIZE.md)}>
          {tier.cta.label}
        </Link>
      )}
      {tier.lead ? (
        <p className="m-0 flex items-start gap-3 rounded-md border border-brand bg-brand-soft px-3 py-2 text-base font-semibold text-ink">
          <span className="mt-1 text-brand">
            <Icon name="sparkles" size={16} />
          </span>
          {tier.lead}
        </p>
      ) : null}
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {tier.features.map((f) => (
          <li key={f.text} className="flex items-start gap-3 text-base text-ink-secondary">
            <span className="mt-1 shrink-0 text-brand">
              <Icon name="check" size={16} />
            </span>
            {f.text}
          </li>
        ))}
      </ul>
    </li>
  );
}

function Pricing({ spot }: { spot: ReturnType<typeof useSpotlight> }) {
  const [billing, setBilling] = useState<Billing>('annual');
  const glowRef = usePauseOffscreen<HTMLDivElement>();
  return (
    <div ref={glowRef} className="tm-pricing-band relative overflow-hidden">
      <div className="tm-glow tm-pricing-glow" aria-hidden="true" />
    <Section id="pricing" label="Pricing">
      <Heading sub="Claim your board free, forever. Paid plans are in early access.">Pricing</Heading>
      <div className="tm-reveal mb-7 flex justify-center">
        <BillingToggle value={billing} onChange={setBilling} />
      </div>
      <ul className="tm-tiers m-0 grid list-none gap-4 p-0">
        {TIERS.map((t, i) => (
          <TierCard key={t.name} tier={t} billing={billing} index={i} spot={spot} />
        ))}
      </ul>
      <p className="m-0 mt-5 text-center text-xs text-ink-muted">Prices may change before general availability.</p>
    </Section>
    </div>
  );
}

// ------------------------------------------------------------ FAQ

const FAQS: Array<{ q: string; a: ReactNode }> = [
  {
    q: 'Someone already created a board for our product. Is that allowed?',
    a: 'Yes. Boards are open so users can give feedback anywhere. Claim it and you get the Verified team badge, team voice and the dashboard.',
  },
  {
    q: "What if we don't work on the product's domain?",
    a: 'You can verify with a DNS record instead. If someone else claimed your board by mistake, you can report the wrong owner or ask to join their team.',
  },
  {
    q: 'Do we have to install anything?',
    a: "No. There's no SDK and no widget. Share the board link, or add the feedback badge to your README.",
  },
  { q: 'Can we hide or reject posts?', a: 'Yes. Your team can hide posts and replies, merge duplicates (and undo a merge), close posts you won’t pursue, and block accounts from your board. Anyone can report abuse to us.' },
  {
    q: 'How much does it cost?',
    a: (
      <>
        Claiming your board is free, forever. Paid plans add integrations, more boards and enterprise controls. See{' '}
        <a href="#pricing" className="tm-link font-semibold text-ink">
          Pricing
        </a>{' '}
        for what&rsquo;s in each.
      </>
    ),
  },
];

function FaqItem({ q, a }: { q: string; a: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li className="tm-faq border-b border-line" data-open={open}>
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-a`}
          id={`${id}-q`}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-4 border-0 bg-transparent py-5 text-left text-md font-semibold text-ink hover:text-brand"
        >
          <span className="flex-1">{q}</span>
          <span className="tm-chevron text-ink-muted">
            <Icon name="chevron-down" size={18} />
          </span>
        </button>
      </h3>
      <div id={`${id}-a`} role="region" aria-labelledby={`${id}-q`} hidden={!open}>
        {open ? <div className="tm-faq-body pb-5 text-base text-ink-secondary">{a}</div> : null}
      </div>
    </li>
  );
}

function Faq() {
  return (
    <Section id="faq" label="FAQ">
      <Heading>FAQ</Heading>
      <ul className="tm-reveal m-0 mx-auto flex max-w-content list-none flex-col border-t border-line p-0">
        {FAQS.map((f) => (
          <FaqItem key={f.q} q={f.q} a={f.a} />
        ))}
      </ul>
    </Section>
  );
}

// ------------------------------------------------------- final CTA

function FinalCta() {
  const ref = usePauseOffscreen<HTMLElement>();
  return (
    <section ref={ref} data-theme="dark" aria-labelledby="teams-cta-title" className="tm-cta bg-page text-ink">
      <div className="tm-glow" aria-hidden="true" />
      <div className="tm-grain" aria-hidden="true" />
      <div className="tm-reveal mx-auto flex w-full max-w-landing flex-col items-center gap-5 px-7 py-10 text-center max-sm:px-4 max-sm:py-9">
        <div className="h-10" aria-hidden="true" />
        <h2 id="teams-cta-title" className="m-0 max-w-hero text-hero font-bold text-ink">
          Your users are waiting. Answer them.
        </h2>
        <p className="m-0 max-w-hero-lede text-hero-lede text-ink-secondary">Find your product, claim its board, and send your first official reply today.</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <ClaimButton />
          <FindLink />
        </div>
        <div className="h-10" aria-hidden="true" />
      </div>
    </section>
  );
}

// ------------------------------------------------------------ footer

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
      { label: 'X (Twitter)', href: 'https://x.com/publisensehq' },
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

const FOOTER_LINK = 'text-base text-ink-secondary no-underline transition-colors duration-120 hover:text-ink';

function TeamsFooter() {
  return (
    <footer aria-label="Site footer" className="border-t border-line">
      <div className="mx-auto grid w-full max-w-landing grid-cols-5 gap-8 px-7 py-10 max-md:grid-cols-2 max-sm:px-4 max-sm:py-8">
        <div className="col-span-2 flex flex-col gap-3">
          <Link to="/" aria-label="Publisense home" className="flex items-center gap-2 text-ink no-underline">
            <BrandSymbol />
            <span className="text-lg font-bold">Publisense</span>
          </Link>
          <p className="m-0 max-w-hero-lede text-base text-ink-secondary">Public feedback boards where users post, upvote, and hear back from your team.</p>
        </div>
        {FOOTER_COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title} className="flex flex-col gap-3">
            <span className="text-sm font-semibold text-ink">{col.title}</span>
            {col.links.map((l) =>
              l.to ? (
                <Link key={l.label} to={l.to} className={FOOTER_LINK}>
                  {l.label}
                </Link>
              ) : (
                <a
                  key={l.label}
                  href={l.href}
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
      <div className="border-t border-line">
        <div className="mx-auto w-full max-w-landing px-7 py-5 text-sm text-ink-muted max-sm:px-4">© 2026 Publisense</div>
      </div>
    </footer>
  );
}

// ------------------------------------------------------------------ page

export default function TeamsPage() {
  usePageTitle('Publisense for teams');
  const root = useReveal<HTMLDivElement>();
  const spot = useSpotlight();
  const reduced = useReducedMotion();
  return (
    <div ref={root} data-reduced-motion={reduced || undefined} className="flex min-h-dvh flex-col bg-page text-ink">
      <TeamsNav />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Hero />
        <LogoWall />
        <BigIdea spot={spot} />
        <AlreadyExists />
        <HowItWorks />
        <Benefits />
        <SizeTabs />
        <Trust spot={spot} />
        <Pricing spot={spot} />
        <Faq />
        <FinalCta />
      </main>
      <TeamsFooter />
    </div>
  );
}
