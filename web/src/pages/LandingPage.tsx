import { useMemo } from 'react';
import { Link } from 'react-router';
import { isLive, useBoards, useHubs, useTrending } from '../api';
import {
  CategoriesSection,
  CompaniesSection,
  ForTeamsSection,
  HomeLoadError,
  HomeSkeleton,
  HowItWorksSection,
  JustShippedSection,
  TopPostsBand,
  TrendingProductsSection,
} from '../home/HomeSections';
import { HeroSearch, PopularChips } from '../home/HeroSearch';
import { companyHubs, eyebrowLabel, rankTrendingProducts } from '../home/homeData';
import { HOME_TITLE, usePageTitle } from '../lib/usePageTitle';
import { BrandSymbol } from '../shell/BrandMark';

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

/**
 * Footer under app pages without a right rail, signed in or out: the site footer from
 * the homepage mockup (brand, Product, Teams, Company, Legal).
 */
export function LandingFooter() {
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
          <PopularChips boards={liveBoards} />
        </div>
      </section>

      {boards.isPending || hubs.isPending ? (
        <HomeSkeleton />
      ) : boards.isError || hubs.isError ? (
        <HomeLoadError
          onRetry={() => {
            void boards.refetch();
            void hubs.refetch();
          }}
          retrying={boards.isRefetching || hubs.isRefetching}
        />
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
