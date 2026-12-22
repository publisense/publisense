import { useMemo } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { isLive, useBoards, useFollowedScopes, useHomePosts, useHubs, useJustShipped, useTrending, useWanted, type Board, type Hub } from '../api';
import { HeroSearch, PopularChips } from '../home/HeroSearch';
import {
  CategoriesSection,
  CompaniesSection,
  HomeLoadError,
  HomeSkeleton,
  JustShippedSection,
  TopPostsBand,
  TrendingProductsSection,
  YourProductsSection,
} from '../home/HomeSections';
import { companyHubs, rankTrendingProducts } from '../home/homeData';
import { HOME_TITLE, usePageTitle } from '../lib/usePageTitle';
import { useViewer } from '../lib/viewer';
import { LandingPage } from './LandingPage';

/**
 * Home (`/`): signed-out visitors see LandingPage; signed-in members see the same
 * Home sections under the homepage's inline search and Popular chips (Your products
 * when following ≥1 board or hub, Trending products, Top posts with New on
 * Publisense, Just shipped, Browse by category, Companies), without the hero copy and
 * the pitch (How it works, For teams). Adding a product lives in the search dropdown
 * ("Can't find it? Add …"), as on the signed-out Home.
 * Legacy `/?scope=following` links redirect to `/feed?scope=following`.
 */
export function HomePage() {
  const { viewer, ready } = useViewer();
  const [params] = useSearchParams();

  if (params.get('scope') === 'following') {
    const next = new URLSearchParams(params);
    next.set('scope', 'following');
    return <Navigate to={`/feed?${next.toString()}`} replace />;
  }

  if (!viewer && ready) {
    return <LandingPage />;
  }

  return <SignedInHome viewerId={viewer?.id ?? null} ready={ready} />;
}

function SignedInHome({ viewerId, ready = true }: { viewerId: string | null; ready?: boolean }) {
  usePageTitle(HOME_TITLE, { full: true });
  const boards = useBoards();
  const hubs = useHubs();
  const follows = useFollowedScopes(viewerId);
  // Warm Discover's post queries in wave 1 so they never wait behind boards + hubs.
  useHomePosts(60, viewerId);
  useWanted(true, viewerId);
  useJustShipped(90);

  const liveBoards = useMemo(() => (boards.data ?? []).filter(isLive), [boards.data]);
  const companies = useMemo(() => companyHubs(hubs.data ?? []), [hubs.data]);

  return (
    <section aria-labelledby="page-title" className="flex flex-col">
      <h1 id="page-title" className="sr-only">
        Home
      </h1>
      <div className="flex flex-col items-center pt-5 max-sm:pt-2">
        <div className="mx-auto w-full max-w-home-search">
          <HeroSearch boards={liveBoards} hubs={companies} />
        </div>
        <PopularChips boards={liveBoards} />
      </div>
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
        <Discover boards={liveBoards} hubs={hubs.data ?? []} companies={companies} followed={follows.data} />
      )}
    </section>
  );
}

/** The same sections as the signed-out Home, without its hero and pitch (How it works, For teams). */
function Discover({ boards, hubs, companies, followed }: { boards: Board[]; hubs: Hub[]; companies: Hub[]; followed: Set<string> | undefined }) {
  const recent = useTrending(boards, 12);
  const trending = useMemo(() => rankTrendingProducts(boards, recent.data ?? []), [boards, recent.data]);

  return (
    <>
      <YourProductsSection boards={boards} hubs={hubs} followed={followed} />
      <TrendingProductsSection trending={trending} />
      <TopPostsBand boards={boards} />
      <JustShippedSection />
      <CategoriesSection boards={boards} />
      <CompaniesSection hubs={companies} />
    </>
  );
}
