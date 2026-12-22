import { lazy, Suspense, useState } from 'react';
import { isLive, matchesAll, type Board } from '../api';
import { useSkipOnboardingForPendingAction } from '../lib/pendingAuthAction';
import { hasPendingComposerIntent } from '../lib/postDraft';
import { useViewer } from '../lib/viewer';
import { useComposerOpen } from './composer';

/** Boards shown before anything is typed: the most active ones. */
export const ONBOARDING_SHOWN = 12;
/** Picks needed before Continue unlocks; Skip is always there. */
export const ONBOARDING_MIN = 3;

export const ONBOARDING_COPY = {
  title: 'Follow a few products',
  description: 'Their posts fill your Following feed.',
  search: 'Search products',
  none: 'No products match that.',
  skip: 'Skip',
  cont: 'Continue',
  failed: 'We couldn’t follow some of those. Try again from their boards.',
};

/** Most active first: posts, then followers, then name. */
export function onboardingBoards(boards: Board[], q: string): Board[] {
  const live = boards.filter(isLive);
  const term = q.trim();
  const list = term ? live.filter((b) => matchesAll(`${b.name} ${b.tagline ?? ''}`, term)) : live;
  const sorted = [...list].sort((a, b) => b.post_count - a.post_count || b.follower_count - a.follower_count || a.name.localeCompare(b.name));
  return term ? sorted : sorted.slice(0, ONBOARDING_SHOWN);
}

const LazyOnboardingDialogBody = lazy(() =>
  import('./OnboardingDialogBody').then((m) => ({ default: m.OnboardingDialogBody })),
);

/**
 * First-run onboarding, once per new account: pick a few products to follow,
 * then land on the Following feed. Finishing, Skip, Escape or closing all mark
 * it done (user metadata), so it never comes back on any device.
 */
export function OnboardingDialog() {
  const { viewer, refresh } = useViewer();
  const composerOpen = useComposerOpen();
  const skipForPendingAction = useSkipOnboardingForPendingAction();
  const [done, setDone] = useState(false);
  const open = Boolean(viewer?.onboard) && !composerOpen && !skipForPendingAction && !hasPendingComposerIntent();

  if (!open || done || !viewer) return null;
  return (
    <Suspense fallback={null}>
      <LazyOnboardingDialogBody viewer={viewer} refresh={refresh} onDone={() => setDone(true)} />
    </Suspense>
  );
}
