import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { isLive, logoSrc, useBoards, useHubs, useTrending } from '../api';
import { CategoriesSection, CompaniesSection, ForTeamsSection, HowItWorksSection, JustShippedSection, TopPostsBand, TrendingProductsSection } from '../home/HomeSections';
import { HeroSearch } from '../home/HeroSearch';
import { companyHubs, eyebrowLabel, popularBoards, rankTrendingProducts } from '../home/homeData';
import { HOME_TITLE, usePageTitle } from '../lib/usePageTitle';
import { useViewer } from '../lib/viewer';
import { LoadError } from '../posts/PostList';
import { BrandSymbol } from '../shell/BrandMark';
import { SearchWell } from '../shell/SearchWell';
import { useAuthDialog } from '../shell/auth';
import { BoardAvatar, Button, SkeletonBlock } from '../ui';

/**
 * Signed-out Landing Header: sticky brand mark, scroll-revealed compact search
 * trigger, and Sign in. No Explore link (this surface IS discovery).
 */
export function LandingHeader() {
  const { openAuth } = useAuthDialog();
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    setScrolled(false);
    if (typeof IntersectionObserver !== 'function') return;
    const target = document.getElementById('hero-search-anchor');
    if (!target) return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setScrolled(!entry.isIntersecting);
      },
      { rootMargin: '-54px 0px 0px 0px', threshold: 0 },
    );
    io.observe(target);
    return () => io.disconnect();
  }, [pathname]);

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-glass backdrop-blur-md">
      <div className="mx-auto flex h-9 w-full max-w-landing items-center gap-4 px-7 max-sm:gap-2 max-sm:px-3">
        <Link to="/" aria-label="Publisense home" className="flex shrink-0 items-center gap-2 text-md font-bold text-ink no-underline">
          <BrandSymbol />
          <span>Publisense</span>
        </Link>
        <div className="flex min-w-0 flex-1 justify-center max-md:hidden">
          {scrolled ? (
            <SearchWell
              className="max-w-dialog"
              triggerClassName="h-7 rounded-pill text-sm"
            />
          ) : null}
        </div>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <Button size="sm" onClick={() => openAuth('signin')}>
            Sign in
          </Button>
        </span>
      </div>
    </header>
  );
}

/**
 * Footer under app pages without a right rail. Signed out it is the site footer from the
 * homepage mockup (Product, Teams, Company, Legal); signed in it stays a single quiet line.
 */
export function LandingFooter() {
  const { viewer, ready } = useViewer();
  if (ready && !viewer) return <SiteColumnsFooter />;
  return (
    <footer aria-label="Site footer" className="border-t border-line py-6">
      <div className="mx-auto flex w-full max-w-wide flex-wrap items-center justify-center gap-4 px-6 text-sm text-ink-muted max-sm:px-3">
        <nav aria-label="Footer links" className="flex flex-wrap items-center gap-4">
          <Link to="/about" className="text-ink-muted no-underline transition-colors duration-120 hover:text-ink">
            About
          </Link>
          <Link to="/terms" className="text-ink-muted no-underline transition-colors duration-120 hover:text-ink">
            Terms
          </Link>
          <Link to="/privacy" className="text-ink-muted no-underline transition-colors duration-120 hover:text-ink">
            Privacy
          </Link>
        </nav>
        <span>© 2026 Publisense</span>
      </div>
    </footer>
  );
}

type FooterLink = { label: string; to?: string; href?: string };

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
    links: [
      { label: 'About', to: '/about' },
      { label: 'X @publisensehq', href: 'https://x.com/publisensehq' },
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

const FOOTER_LINK = 'text-base text-ink-secondary no-underline transition-colors duration-120 hover:text-brand max-sm:flex max-sm:min-h-tap max-sm:items-center';

function SiteColumnsFooter() {
  return (
    <footer aria-label="Site footer" className="border-t border-line">
      <div className="mx-auto grid w-full max-w-wide grid-cols-6 gap-7 px-6 pt-9 pb-7 max-lg:grid-cols-4 max-sm:grid-cols-2 max-sm:gap-5 max-sm:px-4">
        <div className="col-span-2 max-lg:col-span-4 max-sm:col-span-2">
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
              l.to ? (
                <Link key={l.label} to={l.to} className={FOOTER_LINK}>
                  {l.label}
                </Link>
              ) : (
                <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>
                  {l.label}
                </a>
              ),
            )}
          </nav>
        ))}
      </div>
      <div className="mx-auto w-full max-w-wide px-6 pb-7 max-sm:px-4">
        <div className="border-t border-line pt-5 text-sm text-ink-muted">© 2026 Publisense</div>
      </div>
    </footer>
  );
}

/**
 * Signed-out `/`: the approved homepage mockup (Dec 2026). Hero with the inline
 * search, then Trending products, Top posts beside the rail, Just shipped, Browse by
 * category, Companies, How it works and For teams. Data sections hide when production
 * has nothing honest to show (home/homeData.ts).
 */
export function LandingPage() {
  usePageTitle(HOME_TITLE, { full: true });
  const boards = useBoards();
  const hubs = useHubs();

  const liveBoards = useMemo(() => (boards.data ?? []).filter(isLive), [boards.data]);
  const liveHubs = useMemo(() => companyHubs(hubs.data ?? []), [hubs.data]);
  const recent = useTrending(liveBoards, 12);
  const trending = useMemo(() => rankTrendingProducts(liveBoards, recent.data ?? []), [liveBoards, recent.data]);
  const eyebrow = boards.isSuccess ? eyebrowLabel(liveBoards.length) : null;
  const chips = useMemo(() => popularBoards(liveBoards, 7), [liveBoards]);
  const ready = boards.isSuccess && hubs.isSuccess;

  return (
    <div className="flex flex-col">
      <section aria-labelledby="page-title" className="pt-10 pb-9 text-center max-sm:pt-8 max-sm:pb-7">
        <div className="mx-auto flex w-full flex-col items-center">
          {eyebrow ? (
            <span className="mb-6 inline-flex h-7 items-center gap-2 rounded-pill border border-line px-3 text-sm font-medium text-ink-secondary">
              <span aria-hidden="true" className="size-2 rounded-pill bg-ink-muted" />
              {eyebrow}
            </span>
          ) : null}
          <h1 id="page-title" className="m-0 mx-auto w-full max-w-home-hero text-center text-home-hero font-semibold text-balance text-ink max-md:text-home-hero-sm">
            Feature requests and bugs for the products you use.
          </h1>
          <p className="mx-auto mt-5 mb-0 w-full max-w-home-lede text-center text-hero-lede text-ink-secondary max-sm:text-md">
            Upvote what matters, follow along, and see what teams ship.
          </p>
          <div id="hero-search-anchor" className="mx-auto mt-8 w-full max-w-home-search">
            <HeroSearch boards={liveBoards} hubs={liveHubs} />
          </div>
          {chips.length >= 3 ? (
            <div className="mt-5 flex w-full flex-wrap items-center justify-center gap-2 text-sm text-ink-muted max-md:-mx-3 max-md:w-auto max-md:self-stretch max-md:flex-nowrap max-md:justify-start max-md:overflow-x-auto max-md:px-3 scrollbar-none">
              <span className="shrink-0">Popular:</span>
              {chips.map((b) => (
                <Link
                  key={b.id}
                  to={`/b/${b.slug}`}
                  className="inline-flex h-7 shrink-0 items-center gap-2 rounded-pill border border-line pr-3 pl-1 whitespace-nowrap text-ink-secondary no-underline transition-colors duration-120 hover:border-line-strong hover:text-ink max-md:h-tap"
                >
                  <BoardAvatar name={b.name} color={b.color} logoSrc={logoSrc(b)} size="xs" decorative className="rounded-pill" />
                  {b.name}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {boards.isPending || hubs.isPending ? (
        <div className="py-9" aria-busy="true">
          <SkeletonBlock className="mb-6 h-4 w-1/4" />
          <div className="flex gap-4 overflow-hidden">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex w-board-card shrink-0 flex-col gap-3 rounded-lg border border-line bg-card p-5">
                <div className="flex items-center gap-3">
                  <SkeletonBlock className="size-8 rounded-md" />
                  <SkeletonBlock className="h-3 w-1/2" />
                </div>
                <SkeletonBlock className="h-3 w-3/4" />
                <SkeletonBlock className="h-3 w-1/3" />
              </div>
            ))}
          </div>
        </div>
      ) : boards.isError || hubs.isError ? (
        <div className="py-9">
          <LoadError
            title="We couldn’t load the products"
            onRetry={() => {
              void boards.refetch();
              void hubs.refetch();
            }}
            retrying={boards.isRefetching || hubs.isRefetching}
          />
        </div>
      ) : (
        <TrendingProductsSection trending={trending} />
      )}

      {ready ? <TopPostsBand boards={liveBoards} /> : null}
      <JustShippedSection />
      {ready ? <CategoriesSection boards={liveBoards} /> : null}
      {ready ? <CompaniesSection hubs={liveHubs} /> : null}
      <HowItWorksSection />
      <ForTeamsSection />
    </div>
  );
}
