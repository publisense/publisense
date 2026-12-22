import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { boardKeys, compactCount, logoSrc, markOnboarded, setScopeFollow, useBoards } from '../api';
import { cx } from '../lib/cx';
import type { Viewer } from '../lib/viewer';
import { BoardAvatar, Button, Dialog, Icon, Input, SkeletonBlock, useToast } from '../ui';
import { ONBOARDING_COPY, ONBOARDING_MIN, onboardingBoards } from './OnboardingDialog';

export function OnboardingDialogBody({
  viewer,
  refresh,
  onDone,
}: {
  viewer: Viewer;
  refresh: () => void;
  onDone: () => void;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const boards = useBoards();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);

  const shown = useMemo(() => onboardingBoards(boards.data ?? [], q), [boards.data, q]);

  function toggle(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function finish(follow: boolean) {
    if (busy) return;
    if (!follow) {
      onDone();
      await markOnboarded();
      refresh();
      return;
    }
    setBusy(true);
    const results = await Promise.allSettled([...picked].map((id) => setScopeFollow('board', id, viewer.id, true)));
    await markOnboarded();
    setBusy(false);
    onDone();
    if (results.some((r) => r.status === 'rejected')) toast(ONBOARDING_COPY.failed);
    void qc.invalidateQueries({ queryKey: boardKeys.follows(viewer.id) });
    void qc.invalidateQueries({ queryKey: boardKeys.boards });
    void qc.invalidateQueries({ queryKey: ['posts', 'feed', 'following'] });
    refresh();
    navigate('/feed?scope=following');
  }

  const ready = picked.size >= ONBOARDING_MIN;
  return (
    <Dialog
      open
      size="lg"
      onClose={() => void finish(false)}
      dismissable={false}
      title={ONBOARDING_COPY.title}
      description={ONBOARDING_COPY.description}
      footer={
        <>
          <Button variant="secondary" onClick={() => void finish(false)} disabled={busy}>
            {ONBOARDING_COPY.skip}
          </Button>
          <Button onClick={() => void finish(true)} disabled={!ready} loading={busy}>
            {ready ? ONBOARDING_COPY.cont : `${ONBOARDING_COPY.cont} (${picked.size}/${ONBOARDING_MIN})`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Input
          type="search"
          aria-label={ONBOARDING_COPY.search}
          placeholder={ONBOARDING_COPY.search}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {boards.isLoading ? (
          <div aria-hidden="true" className="grid grid-cols-2 gap-2 max-sm:grid-cols-1">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex items-center gap-3 rounded-md border border-line p-3">
                <SkeletonBlock className="size-7 rounded-sm" />
                <SkeletonBlock className="h-4 flex-1" />
              </div>
            ))}
          </div>
        ) : shown.length === 0 ? (
          <p className="m-0 py-6 text-center text-sm text-ink-muted">{ONBOARDING_COPY.none}</p>
        ) : (
          <ul aria-label="Products" className="m-0 grid list-none grid-cols-2 gap-2 p-0 max-sm:grid-cols-1">
            {shown.map((b) => {
              const on = picked.has(b.id);
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(b.id)}
                    className={cx(
                      'flex w-full min-w-0 items-center gap-3 rounded-md border bg-card p-3 text-left transition-colors duration-120',
                      on ? 'border-brand' : 'border-line hover:border-line-strong',
                    )}
                  >
                    <BoardAvatar name={b.name} color={b.color} logoSrc={logoSrc(b)} size="md" decorative />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-base font-semibold text-ink">{b.name}</span>
                      <span className="truncate text-sm text-ink-muted">
                        {b.post_count > 0 ? `${compactCount(b.post_count)} ${b.post_count === 1 ? 'post' : 'posts'}` : b.tagline}
                      </span>
                    </span>
                    <span className={cx('shrink-0', on ? 'text-brand' : 'text-ink-muted')} aria-hidden="true">
                      <Icon name={on ? 'check' : 'plus'} size={16} strokeWidth={2.2} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
