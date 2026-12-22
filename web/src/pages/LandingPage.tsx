import { useMemo } from 'react';
import { isLive, useBoards, useHomePosts, useHubs, useTrending, useWanted } from '../api';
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
  // Kick off TopPostsBand queries in wave 1 so they never wait behind boards + hubs.
  useHomePosts(60, null);
  useWanted(true, null);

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
