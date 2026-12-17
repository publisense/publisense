import { useMemo } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { isLive, useBoards, useFollowedScopes, useHubs, useTrending, type Board, type Hub } from '../api';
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
import { AddProductLink } from '../products/AddProductDialog';
import { SearchWell } from '../shell/SearchWell';
import { LandingPage } from './LandingPage';

/**
 * Home (`/`): signed-out visitors see LandingPage; signed-in members see the
 * same Home sections under the search trigger (Your products when following ≥1
 * board or hub, Trending products, Top posts with New on Publisense, Just shipped,
 * Browse by category, Companies) and Add a product.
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

  const liveBoards = useMemo(() => (boards.data ?? []).filter(isLive), [boards.data]);

  return (
    <section aria-labelledby="page-title" className="flex flex-col">
      <h1 id="page-title" className="sr-only">
        Home
      </h1>
      <SearchWell triggerClassName="h-9 border-line-strong text-md" />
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
        <Discover boards={liveBoards} hubs={hubs.data ?? []} followed={follows.data} />
      )}
      {ready && boards.isSuccess && hubs.isSuccess ? <MissingProduct /> : null}
    </section>
  );
}

/** The same sections as the signed-out Home, without its hero and pitch (How it works, For teams). */
function Discover({ boards, hubs, followed }: { boards: Board[]; hubs: Hub[]; followed: Set<string> | undefined }) {
  const recent = useTrending(boards, 12);
  const trending = useMemo(() => rankTrendingProducts(boards, recent.data ?? []), [boards, recent.data]);
  const companies = useMemo(() => companyHubs(hubs), [hubs]);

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

/** Bottom of Home: the way to add a product that isn't here yet. */
function MissingProduct() {
  return (
    <p className="m-0 mt-6 rounded-md border border-dashed border-line-strong bg-card px-4 py-4 text-center text-base text-ink-secondary">
      Can’t find a product you use? <AddProductLink>Add it</AddProductLink>
    </p>
  );
}
