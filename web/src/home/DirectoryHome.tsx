import { useMemo, type ReactNode } from 'react';
import { isLive, useBoards, useFollowedScopes, useHomePosts, useHubs, useTrending, useWanted } from '../api';
import { HeroSearch } from './HeroSearch';
import { CategoryChips, CategoryTileRow, FollowingRow, LatestPostsSection, NewOnPublisenseSection } from './DirectorySections';
import { CompaniesSection, HomeLoadError, HomeSkeleton, JustShippedSection, TrendingProductsSection } from './HomeSections';
import { categoryRows, companyHubs, homeCategoryRows, rankTrendingProducts } from './homeData';

/**
 * Home (`/`) as a product directory, signed in and out alike (directory mockup v4,
 * Dec 2026): the search and category chips, then Following (signed in), Trending this
 * week, and the busiest category rows threaded between Companies, Latest from users
 * and New on Publisense. `heading` is the page's h1 (visually hidden).
 */
export function DirectoryHome({ heading, viewerId, ready = true }: { heading: ReactNode; viewerId: string | null; ready?: boolean }) {
  const boards = useBoards();
  const hubs = useHubs();
  const follows = useFollowedScopes(viewerId);
  // Warm the post queries in wave 1 so they never wait behind boards + hubs.
  useHomePosts(60, viewerId);
  useWanted(true, viewerId);

  const liveBoards = useMemo(() => (boards.data ?? []).filter(isLive), [boards.data]);
  const companies = useMemo(() => companyHubs(hubs.data ?? []), [hubs.data]);
  const allRows = useMemo(() => categoryRows(liveBoards), [liveBoards]);
  const rows = useMemo(() => homeCategoryRows(allRows), [allRows]);
  const recent = useTrending(liveBoards, 12);
  const trending = useMemo(() => rankTrendingProducts(liveBoards, recent.data ?? []), [liveBoards, recent.data]);

  const row = (i: number) => (rows[i] ? <CategoryTileRow row={rows[i]} /> : null);

  return (
    <section aria-labelledby="page-title" className="flex flex-col">
      <h1 id="page-title" className="sr-only">
        {heading}
      </h1>
      <div id="hero-search-anchor" className="w-full pt-5 max-sm:pt-2">
        <HeroSearch boards={liveBoards} hubs={companies} />
      </div>
      <CategoryChips rows={allRows} />
      {!ready || boards.isPending || hubs.isPending ? (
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
        <div className="flex flex-col pt-2">
          {viewerId ? <FollowingRow boards={liveBoards} hubs={hubs.data ?? []} followed={follows.data} /> : null}
          <TrendingProductsSection trending={trending} />
          {row(0)}
          <CompaniesSection hubs={companies} />
          {row(1)}
          <LatestPostsSection />
          <JustShippedSection />
          {row(2)}
          <NewOnPublisenseSection boards={liveBoards} />
          {row(3)}
          {row(4)}
        </div>
      )}
    </section>
  );
}
