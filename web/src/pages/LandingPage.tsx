import { DirectoryHome } from '../home/DirectoryHome';
import { HOME_TITLE, usePageTitle } from '../lib/usePageTitle';

/**
 * Signed-out `/`: Home as a product directory (directory mockup v4, Dec 2026), the
 * same page members see without their Following row. The headline stays as the
 * page's h1 for search engines and screen readers. Data sections hide when
 * production has nothing honest to show (home/homeData.ts).
 */
export function LandingPage() {
  usePageTitle(HOME_TITLE, { full: true });
  return <DirectoryHome heading="Feature requests and bugs for the products you use" viewerId={null} />;
}
