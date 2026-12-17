import { useQuery } from '@tanstack/react-query';
import { fetchHomePosts, fetchJustShipped, fetchPostSummary, fetchTopPostsOn } from './home';

/* TanStack Query hooks for the signed-out Home's reads (api/home.ts). */

export const homeKeys = {
  posts: (limit: number) => ['posts', 'home', 'latest', limit] as const,
  shipped: (days: number) => ['posts', 'home', 'shipped', days] as const,
  topOn: (ids: string[], limit: number) => ['posts', 'home', 'topOn', ids.join(','), limit] as const,
  pick: (id: string) => ['posts', 'home', 'pick', id] as const,
};

export function useHomePosts(limit = 60) {
  return useQuery({ queryKey: homeKeys.posts(limit), queryFn: () => fetchHomePosts(limit), staleTime: 60_000 });
}

export function useJustShipped(days = 90) {
  return useQuery({ queryKey: homeKeys.shipped(days), queryFn: () => fetchJustShipped(days), staleTime: 5 * 60_000 });
}

export function useTopPostsOn(boardIds: string[], limit = 3, enabled = true) {
  return useQuery({
    queryKey: homeKeys.topOn(boardIds, limit),
    queryFn: () => fetchTopPostsOn(boardIds, limit),
    enabled: enabled && boardIds.length > 0,
    staleTime: 5 * 60_000,
  });
}

export function usePostSummary(id: string | null) {
  return useQuery({
    queryKey: homeKeys.pick(id ?? ''),
    queryFn: () => fetchPostSummary(id ?? ''),
    enabled: Boolean(id),
    staleTime: 10 * 60_000,
  });
}
