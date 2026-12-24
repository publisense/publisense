import { Navigate, useSearchParams } from 'react-router';
import { DirectoryHome } from '../home/DirectoryHome';
import { HOME_TITLE, usePageTitle } from '../lib/usePageTitle';
import { useViewer } from '../lib/viewer';
import { LandingPage } from './LandingPage';

/**
 * Home (`/`): the product directory (directory mockup v4, Dec 2026). Signed-out
 * visitors get LandingPage; members get the same page with their Following row on
 * top. Adding a product lives in the search dropdown ("Can't find it? Add …").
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
  return <DirectoryHome heading="Home" viewerId={viewerId} ready={ready} />;
}
