import { useEffect, useMemo } from 'react';
import { summarizeCategories, useBoards } from '../api';
import { CategoryCard } from '../boards/parts';
import { usePageTitle } from '../lib/usePageTitle';
import { LoadError } from '../posts/PostList';
import { AddProductLink } from '../products/AddProductDialog';
import { SkeletonBlock } from '../ui';

/**
 * Categories directory (`/categories`): dedicated view opened from the
 * "All categories →" link above Categories on Landing and Home, or the
 * Categories link in NavRail. Lists populated categories in canonical order
 * in a 3-column grid linking to `/c/:category`.
 */
export function CategoriesPage() {
  usePageTitle('Categories');
  const boards = useBoards();

  useEffect(() => {
    if (typeof window !== 'undefined' && !navigator.userAgent.includes('jsdom')) {
      window.scrollTo(0, 0);
    }
  }, []);

  const categories = useMemo(() => summarizeCategories(boards.data ?? []), [boards.data]);

  return (
    <section aria-labelledby="page-title" className="flex flex-col">
      <h1 id="page-title" className="m-0 mb-6 text-2xl font-bold text-ink">
        Categories
      </h1>

      {boards.isPending ? (
        <div className="grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-md:gap-3" aria-busy="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex flex-col gap-6 rounded-lg border border-line bg-card p-5">
              <SkeletonBlock className="h-4 w-1/2" />
              <SkeletonBlock className="h-6 w-1/3" />
            </div>
          ))}
        </div>
      ) : boards.isError ? (
        <LoadError
          title="We couldn’t load categories"
          onRetry={() => void boards.refetch()}
          retrying={boards.isRefetching}
        />
      ) : categories.length === 0 ? (
        <p className="mb-6 rounded-md border border-dashed border-line-strong bg-card px-4 py-6 text-center text-sm text-ink-muted">
          No categories with products yet.
        </p>
      ) : (
        <div className="mb-6">
          <ul aria-label="Categories" className="m-0 grid list-none grid-cols-3 gap-4 p-0 max-lg:grid-cols-2 max-md:gap-3">
            {categories.map((c) => (
              <li key={c.category} className="flex min-w-0">
                <CategoryCard category={c} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {boards.isSuccess ? (
        <p className="m-0 rounded-md border border-dashed border-line-strong bg-card px-4 py-4 text-center text-base text-ink-secondary">
          Can’t find a product you use? <AddProductLink>Add it</AddProductLink>
        </p>
      ) : null}
    </section>
  );
}
