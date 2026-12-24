import type { ReactNode } from 'react';
import { Link } from 'react-router';
import {
  ago,
  CATEGORIES,
  compactCount,
  logoSrc,
  plural,
  shortAge,
  useIsFollowing,
  useScopeFollow,
  type Board,
  type CategorySummary,
  type FollowTarget,
  type Hub,
  type PostSummary,
} from '../api';
import { boardStats } from '../home/homeData';
import { cx } from '../lib/cx';
import { useViewer } from '../lib/viewer';
import { useRequireAuth } from '../shell/auth';
import { BoardAvatar, HubAvatar, Icon, Menu, MenuItemRadio, MenuLabel, Tooltip, TYPE_META, useToast, VerifiedBadge } from '../ui';

/*
 * Pieces shared by the board, hub, Explore and search screens: the follow
 * button, filter menus, board and hub rows and cards, and compact post rows.
 */

// ------------------------------------------------------------------ follow

export function FollowScopeButton({
  target,
  id,
  name,
  boardCount,
  size = 'md',
  showName = false,
  className,
}: {
  target: FollowTarget;
  id: string;
  name: string;
  /** For the hub toast: "all 3 boards, plus any added later". */
  boardCount?: number;
  size?: 'sm' | 'md';
  /** Show the product name inside the button (e.g. "Follow Cursor") when a post-level Follow sits nearby. */
  showName?: boolean;
  className?: string;
}) {
  const { viewer } = useViewer();
  const requireAuth = useRequireAuth();
  const { toast } = useToast();
  const on = useIsFollowing(viewer?.id ?? null, target, id);
  const follow = useScopeFollow(viewer?.id ?? null);
  const idle = target === 'hub' ? 'Follow hub' : showName ? `Follow ${name}` : 'Follow';
  const active = showName ? `Following ${name}` : 'Following';
  const button = (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${on ? 'Following' : 'Follow'} ${name}${target === 'hub' ? ' hub' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        if (
          !requireAuth(target === 'hub' ? 'follow hubs' : 'follow boards', {
            pendingAction: { type: 'follow', target, targetId: id, name },
          })
        ) {
          return;
        }
        const next = !on;
        follow.mutate(
          { target, id, on: next },
          {
            onSuccess: () =>
              toast(
                target === 'hub'
                  ? next
                    ? `Following the ${name} hub · all ${plural(boardCount ?? 0, 'board')}, plus any added later`
                    : `Unfollowed the ${name} hub`
                  : next
                    ? `Following ${name}`
                    : `Unfollowed ${name}`,
              ),
            onError: (err) => toast(err instanceof Error ? err.message : 'Something went wrong. Try again.'),
          },
        );
      }}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-md border font-semibold whitespace-nowrap transition-colors duration-120 hover:bg-subtle',
        size === 'sm' ? 'h-7 px-3 text-sm' : 'h-8 px-4 text-base',
        showName && 'max-w-menu',
        on ? 'border-line bg-subtle font-medium text-ink-secondary' : 'border-line-strong bg-card text-ink',
        className,
      )}
    >
      {showName ? <span className="truncate">{on ? active : idle}</span> : on ? active : idle}
    </button>
  );
  if (!showName) return button;
  return (
    <Tooltip content={on ? `Unfollow ${name}` : `Follow ${name} for new posts and updates`} side="bottom">
      {button}
    </Tooltip>
  );
}

// ------------------------------------------------------------------ filter menus

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

/** A small dropdown (type, status, sort) in the mockup's filter bar. `set` highlights a non-default choice. */
export function ChoiceMenu<T extends string>({
  label,
  value,
  choices,
  onChange,
  align = 'start',
  set,
  heading,
}: {
  label: string;
  value: T;
  choices: Choice<T>[];
  onChange: (v: T) => void;
  align?: 'start' | 'end';
  set?: boolean;
  heading?: string;
}) {
  const current = choices.find((c) => c.value === value) ?? choices[0];
  return (
    <Menu
      align={align}
      label={label}
      trigger={(p) => (
        <button
          type="button"
          {...p}
          aria-label={`${label}: ${current?.label ?? ''}`}
          className={cx(
            'inline-flex items-center gap-1 rounded-sm border-0 py-1 pr-1 pl-2 text-sm font-semibold hover:bg-subtle hover:text-ink aria-expanded:bg-subtle',
            set ? 'bg-subtle text-ink' : 'bg-transparent text-ink-secondary',
          )}
        >
          {current?.label}
          <Icon name="chevron-down" size={14} />
        </button>
      )}
    >
      {heading ? <MenuLabel>{heading}</MenuLabel> : null}
      {choices.map((c) => (
        <MenuItemRadio key={c.value} checked={c.value === value} description={c.hint} onSelect={() => onChange(c.value)}>
          {c.label}
        </MenuItemRadio>
      ))}
    </Menu>
  );
}

// ------------------------------------------------------------------ rows and cards

/** The upvote count box used in roadmap items and compact rows (not a button). */
/** Upvotes on a compact row. Left out at zero (#156): an empty counter is not the row's lead. */
export function VoteCount({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      aria-label={`${count} ${count === 1 ? 'upvote' : 'upvotes'}`}
      className="inline-flex min-w-8 shrink-0 flex-col items-center rounded-sm border border-line px-1 py-1 font-mono text-xs font-semibold text-ink-secondary"
    >
      <Icon name="arrow-up" size={12} />
      {count}
    </span>
  );
}

export const rowLink =
  'flex w-full items-center gap-3 border-0 bg-transparent px-1 py-3 text-left text-ink no-underline transition-colors duration-120 hover:text-brand';

/** A list wrapped in the mockup's bordered card (ex-list). */
export function RowList({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul aria-label={label} className="m-0 list-none rounded-md border border-line bg-card px-3 py-1">
      {children}
    </ul>
  );
}

export function RowItem({ children }: { children: ReactNode }) {
  return <li className="border-t border-line first:border-t-0">{children}</li>;
}

/** Board as a row: tile, name, tagline and follower count. */
export function BoardRow({ board, extra }: { board: Board; extra?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Link to={`/b/${board.slug}`} className={cx(rowLink, 'min-w-0 flex-1')}>
        <BoardAvatar name={board.name} color={board.color} logoSrc={logoSrc(board)} size="md" decorative />
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-1 text-base font-semibold">
            <span className="truncate">{board.name}</span>
            {board.claimed_at ? <VerifiedBadge size="sm" /> : null}
          </span>
          <span className="truncate text-sm text-ink-muted">
            {[board.tagline, board.follower_count > 0 ? plural(board.follower_count, 'follower') : ''].filter(Boolean).join(' · ')}
          </span>
        </span>
      </Link>
      {extra}
    </div>
  );
}

/** Hub as a row: stacked tiles, "{name} hub", its boards and followers. */
export function HubRow({ hub }: { hub: Hub }) {
  return (
    <Link to={`/h/${hub.slug}`} className={rowLink}>
      <HubAvatar
        name={`${hub.name} hub`}
        size="md"
        boards={hub.boards.map((b) => ({ name: b.name, color: b.color, logoSrc: logoSrc(b) }))}
        reserve
        className="min-w-10"
      />
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1 text-base font-semibold">
          <span className="truncate">{hub.name} hub</span>
          {hub.claimed_at ? <VerifiedBadge size="sm" /> : null}
        </span>
        <span className="truncate text-sm text-ink-muted">
          {hub.boards.map((b) => b.name).join(', ')}
          {hub.follower_count > 0 ? ` · ${compactCount(hub.follower_count)} ${hub.follower_count === 1 ? 'follower' : 'followers'}` : ''}
        </span>
      </span>
    </Link>
  );
}

/** A post as a compact row: board tile, title, board · type · age, upvotes. */
export function PostRow({ post }: { post: PostSummary }) {
  const b = post.board;
  return (
    <Link to={`/post/${post.id}`} className={rowLink}>
      <BoardAvatar name={b?.name ?? '?'} color={b?.color} logoSrc={logoSrc(b)} size="sm" decorative />
      <span className="flex min-w-0 flex-1 flex-col">
        {/* Long titles/tokens must break inside the row: with no wrap rule the
            title can run past the vote count and be cut at the card edge. */}
        <span className="text-base font-semibold wrap-anywhere">{post.title}</span>
        <span className="text-sm text-ink-muted">
          {b?.name ?? 'Unknown product'} · {TYPE_META[post.type].label} · {shortAge(post.created_at)}
        </span>
      </span>
      <VoteCount count={post.vote_count} />
    </Link>
  );
}

/**
 * Discovery board card: tile, name, tagline, Follow, and post activity.
 * Stretches to the full row height (`h-full`) with bottom-pinned stats (`mt-auto`)
 * so 1-line and 2-line taglines in the same grid row always render at equal height.
 * Post count shows only above zero (#156); a board with no posts yet shows when
 * it was added instead, so the card footer is never blank or "0 posts".
 */
// Category labels as the category pages print them.
const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.filter((c) => c.value !== 'all').map((c) => [c.value, c.label])) as Record<string, string>;

/**
 * A product board as a card (Home's Trending products, a category page): logo, name,
 * category, two lines of tagline, then posts and followers (or, at zero, when it was
 * added) beside Follow. The whole
 * card links to the board.
 */
export function BoardCard({ board, showCategory = true, now }: { board: Board; showCategory?: boolean; now?: Date }) {
  const category = showCategory && board.category ? CATEGORY_LABELS[board.category] : null;
  // A quiet board says how new it is instead of showing zero counters (#156).
  const stats = boardStats(board, compactCount) || `Added ${ago(board.created_at, now)}`;
  return (
    <article className="relative flex h-full w-full min-w-0 flex-col rounded-lg border border-line bg-card p-5 transition-colors duration-120 hover:border-line-strong">
      <div className="flex min-w-0 items-center gap-3">
        <BoardAvatar name={board.name} color={board.color} logoSrc={logoSrc(board)} size="lg" decorative />
        <div className="flex min-w-0 flex-col">
          <Link to={`/b/${board.slug}`} className="inline-flex min-w-0 items-center gap-1 text-md font-semibold text-ink no-underline after:absolute after:inset-0">
            <span className="truncate">{board.name}</span>
            {board.claimed_at ? <VerifiedBadge size="sm" /> : null}
          </Link>
          {category ? <span className="truncate text-sm text-ink-muted">{category}</span> : null}
        </div>
      </div>
      <p className="m-0 mt-4 mb-5 line-clamp-2 min-h-8 text-base text-ink-secondary wrap-anywhere">{board.tagline}</p>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
        <span className="min-w-0 truncate font-mono text-xs text-ink-muted">{stats}</span>
        <FollowScopeButton target="board" id={board.id} name={board.name} size="sm" className="relative z-1 max-sm:h-tap" />
      </div>
    </article>
  );
}

/** A category as a card (Home's Browse by category, the Categories page): name, product count and up to three logos. */
export function CategoryCard({ category }: { category: CategorySummary }) {
  return (
    <Link
      to={`/c/${category.category}`}
      className="flex h-full w-full flex-col justify-between gap-6 rounded-lg border border-line bg-card p-5 text-ink no-underline transition-colors duration-120 hover:border-line-strong max-md:p-4"
    >
      <span className="min-w-0">
        <span className="block truncate text-md font-semibold">{category.label}</span>
        <span className="block font-mono text-xs text-ink-muted">{plural(category.count, 'product')}</span>
      </span>
      <span className="flex" aria-hidden="true">
        {category.top.map((b, i) => (
          <BoardAvatar key={b.id} name={b.name} color={b.color} logoSrc={logoSrc(b)} size="md" decorative ring className={i > 0 ? '-ml-2' : undefined} />
        ))}
      </span>
    </Link>
  );
}

/**
 * A titled section. `page` is the compact heading app pages use (title left, note or
 * action right); `home` is Home's larger heading with a subline under it.
 */
export function Section({
  title,
  note,
  sub,
  action,
  children,
  id,
  variant = 'page',
  compact = false,
  className,
}: {
  title: string;
  note?: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  id: string;
  variant?: 'page' | 'home';
  /** Home's directory rows sit closer together (directory mockup v4). */
  compact?: boolean;
  className?: string;
}) {
  if (variant === 'home') {
    return (
      <section aria-labelledby={id} className={cx(compact ? 'py-6 max-sm:py-5' : 'py-9 max-sm:py-8', className)}>
        {/* Title and "See all" share a row at every width; the subline sits under both. */}
        <div className="mb-6">
          <div className="flex items-center justify-between gap-4">
            <h2 id={id} className="m-0 text-xl font-semibold text-ink">
              {title}
            </h2>
            {action ? <div className="shrink-0">{action}</div> : null}
          </div>
          {sub ? <p className="m-0 mt-1 text-base text-ink-secondary">{sub}</p> : null}
        </div>
        {children}
      </section>
    );
  }
  return (
    <section aria-labelledby={id} className={cx('mb-6', className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id={id} className="m-0 text-md font-semibold text-ink">
          {title}
        </h2>
        {/* max-sm: descriptive notes yield on phones so they don't crowd headings or sit under the floating button. */}
        {note ? <span className="text-sm text-ink-muted max-sm:hidden">{note}</span> : null}
        {action ? <div className="text-sm text-ink-muted">{action}</div> : null}
      </div>
      {sub ? <p className="m-0 mb-3 text-sm text-ink-muted">{sub}</p> : null}
      {children}
    </section>
  );
}

/** "See all →" beside a Home section title. */
export function SeeAll({ to, children = 'See all' }: { to: string; children?: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 text-base text-ink-secondary no-underline transition-colors duration-120 hover:text-brand max-sm:min-h-tap"
    >
      {children}
      <Icon name="arrow-right" size={14} />
    </Link>
  );
}

export function CardGrid({ children, label, cols = 2 }: { children: ReactNode; label?: string; cols?: 2 | 3 }) {
  return (
    <ul
      aria-label={label}
      className={cx(
        'm-0 grid list-none gap-3 p-0',
        cols === 3 ? 'grid-cols-3 max-lg:grid-cols-2 max-sm:grid-cols-1' : 'grid-cols-2 max-md:grid-cols-1',
      )}
    >
      {children}
    </ul>
  );
}
