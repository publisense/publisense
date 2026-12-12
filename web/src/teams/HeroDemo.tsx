import { useEffect, useRef, useState } from 'react';
import { cx } from '../lib/cx';
import { Icon, type PostStatus } from '../ui';
import { useInView, usePageVisible, useReducedMotion } from './motion';

/*
 * Hero showpiece (effects 1 and 2): one 8 s timeline drives both the typed
 * search and the post card, so they stay in sync. Purely illustrative, so the
 * whole thing is aria-hidden and a visible caption says it is a sample.
 *
 *   0.15–1.35 s  "Example app…" is typed into the search above the card
 *   1.6 s        "board already live" hint pops into the search bar
 *   2.4 s        Under review → Planned
 *   3.6 s        → In progress, votes start ticking 231 → 248
 *   5.2 s        → Shipped, vote count bounces
 *   5.9 s        indented "Team replied" box springs in
 *   7.3 s        crossfade out, then reset at 8 s
 */

const LOOP_MS = 8000;
const TICK_MS = 100;
const QUERY = 'Example app…';
const VOTES_FROM = 231;
const VOTES_TO = 248;
const FLOW: Array<{ status: PostStatus; label: string }> = [
  { status: 'under_review', label: 'Under review' },
  { status: 'planned', label: 'Planned' },
  { status: 'in_progress', label: 'In progress' },
  { status: 'shipped', label: 'Shipped' },
];
/** The settled frame shown under reduced motion: Shipped, 248 votes, reply in. */
const STATIC_T = 6600;

export function statusAt(t: number): PostStatus {
  if (t >= 5200) return 'shipped';
  if (t >= 3600) return 'in_progress';
  if (t >= 2400) return 'planned';
  return 'under_review';
}

export function votesAt(t: number): number {
  if (t < 3600) return VOTES_FROM;
  if (t >= 5200) return VOTES_TO;
  return VOTES_FROM + Math.floor(((t - 3600) / 1600) * (VOTES_TO - VOTES_FROM));
}

function typedAt(t: number): string {
  const n = Math.max(0, Math.min(QUERY.length, Math.floor((t - 150) / 100) + 1));
  return QUERY.slice(0, n);
}

function useTimeline(running: boolean, reduced: boolean): number {
  const [t, setT] = useState(reduced ? STATIC_T : 0);
  useEffect(() => {
    if (reduced) {
      setT(STATIC_T);
      return;
    }
    if (!running) return;
    const id = window.setInterval(() => setT((v) => (v + TICK_MS) % LOOP_MS), TICK_MS);
    return () => window.clearInterval(id);
  }, [running, reduced]);
  return t;
}

export function HeroDemo() {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();
  const inView = useInView(ref);
  const visible = usePageVisible();
  const t = useTimeline(inView && visible, reduced);

  const status = statusAt(t);
  const step = FLOW.findIndex((f) => f.status === status);
  const votes = votesAt(t);
  const shipped = status === 'shipped';
  const typed = typedAt(t);
  const found = t >= 1600;
  const replied = t >= 5900;
  const resetting = !reduced && t >= 7300;

  return (
    <figure className="m-0 flex w-full flex-col gap-3">
      <div ref={ref} aria-hidden="true" className={cx('tm-demo flex w-full flex-col gap-3 text-left', resetting && 'is-resetting', !inView && 'tm-paused')}>
        {/* typing search, just above the card */}
        <div className="flex h-9 items-center gap-3 rounded-pill border border-line bg-card px-4 text-base text-ink">
          <Icon name="search" size={16} className="text-ink-muted" />
          <span className="min-w-0 flex-1 truncate">
            {typed || <span className="text-ink-muted">Search for your product</span>}
            {!reduced ? <span className="tm-caret" /> : null}
          </span>
          <span className={cx('tm-pop flex shrink-0 items-center gap-1 text-sm text-ink-muted', found && 'is-on')}>
            board already live <Icon name="arrow-up-right" size={14} />
          </span>
        </div>

        {/* the board card */}
        <div className="tm-board overflow-hidden rounded-lg border border-line bg-card">
          <div className="flex items-center gap-2 border-b border-line bg-subtle px-4 py-3 text-sm text-ink-secondary">
            <span>
              <b className="font-semibold text-ink">Example app</b> · Feedback board
            </span>
            <span className="ml-auto inline-flex items-center gap-1 rounded-pill bg-brand-soft px-2 py-1 text-xs font-semibold text-brand">
              <Icon name="check" size={12} />
              Verified team
            </span>
          </div>

          <div className="tm-post">
            <div className="tm-vote">
              <Icon name="arrow-up" size={14} className="text-brand" />
              <span key={shipped ? 'done' : 'ticking'} className={cx('font-mono text-md font-bold tabular-nums text-ink', shipped && !reduced && 'tm-bounce')}>
                {votes}
              </span>
            </div>
            <div className="min-w-0">
              <p className="m-0 text-lg font-semibold text-ink">Dark mode for the editor</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {['Feature request', 'macOS', 'Web'].map((tag) => (
                  <span key={tag} className="rounded-sm border border-line px-2 text-xs font-medium text-ink-secondary">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="tm-flow">
            {FLOW.map((f, i) => (
              <span key={f.status} className="contents">
                {i > 0 ? <span className={cx('text-xs', i <= step ? 'text-brand' : 'text-ink-muted')}>→</span> : null}
                <span className={cx('tm-flow-step', i === step && 'is-on', i < step && 'is-done')}>{f.label}</span>
              </span>
            ))}
          </div>

          <div className={cx('tm-spring tm-reply', replied && 'is-on')}>
            <p className="m-0 mb-1 flex items-center gap-2 text-sm font-semibold text-ink">
              <span className="grid size-5 shrink-0 place-items-center rounded-sm bg-brand text-xs font-bold text-on-brand">E</span>
              Example app team
              <span className="rounded-pill bg-brand px-2 text-xs font-semibold text-on-brand">Team replied</span>
            </p>
            <p className="m-0 text-base text-ink-secondary">Shipped today. Thanks to everyone who upvoted, you&rsquo;re all getting a note.</p>
          </div>

          <div className="tm-ghostpost">
            <div className="tm-vote is-small">
              <Icon name="arrow-up" size={12} className="text-brand" />
              <span className="font-mono text-sm font-bold tabular-nums text-ink">131</span>
            </div>
            <span className="h-2 w-3/4 rounded-sm bg-subtle" />
          </div>
        </div>
      </div>
      <figcaption className="text-center text-xs text-ink-muted">Illustration · sample board</figcaption>
    </figure>
  );
}
