import { useMemo } from 'react';
import { Link } from 'react-router';
import { ago, followKey, isLive, logoSrc, useHomePosts, type Board, type Hub } from '../api';
import { FollowScopeButton, Section, SeeAll } from '../boards/parts';
import { cx } from '../lib/cx';
import { useViewer } from '../lib/viewer';
import { BoardAvatar, HubAvatar } from '../ui';
import { HomePostRow } from './HomeSections';
import { addedWithin, categoryRowSub, newestBoards, rankNewPosts, tileMeta, type CategoryRow } from './homeData';

/*
 * Home as a product directory (directory mockup v4, Dec 2026): category chips under
 * the search, Play-style tile rows per category threaded between Trending, Companies,
 * Latest from users and New on Publisense. Every count is real; a section with nothing
 * honest to show renders nothing.
 */

const CARD = 'rounded-lg border border-line bg-card';
const CARD_HOVER = 'transition-colors duration-120 hover:border-line-strong';
const SCROLLER = 'scrollbar-none -mx-1 my-0 flex list-none snap-x snap-mandatory scroll-px-1 gap-4 overflow-x-auto p-1 max-md:-mx-6 max-md:gap-3 max-md:scroll-px-6 max-md:px-6 max-sm:-mx-3 max-sm:scroll-px-3 max-sm:px-3';

// ------------------------------------------------------------------ chips

/** All, then every category with live boards, busiest first. Each chip opens its category page. */
export function CategoryChips({ rows }: { rows: CategoryRow[] }) {
  if (rows.length === 0) return null;
  const chip = 'inline-flex h-7 shrink-0 items-center rounded-pill border px-4 text-base font-medium no-underline transition-colors duration-120 max-sm:h-tap';
  return (
    <nav aria-label="Categories" className="mx-auto w-full">
      <ul className="scrollbar-none m-0 flex list-none gap-2 overflow-x-auto p-0 pt-4 pb-1 max-md:-mx-6 max-md:px-6 max-sm:-mx-3 max-sm:px-3">
        <li className="shrink-0">
          <span aria-current="page" className={cx(chip, 'border-ink bg-ink text-page')}>
            All
          </span>
        </li>
        {rows.map((r) => (
          <li key={r.category} className="shrink-0">
            <Link to={`/c/${r.category}`} className={cx(chip, 'border-line-strong bg-card text-ink-secondary hover:border-ink-muted hover:text-ink')}>
              {r.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// ------------------------------------------------------------------ tile rows

/** A big square logo, Play-store style: the board's logo, else its initial on its colour. */
function TileLogo({ board }: { board: Board }) {
  const src = logoSrc(board);
  return (
    <span
      aria-hidden="true"
      style={{ '--board-color': board.color ?? undefined }}
      className="grid aspect-square w-full place-items-center overflow-hidden rounded-tile border border-line bg-board text-2xl font-bold text-on-brand max-md:rounded-tile-sm"
    >
      {src ? <img src={src} alt="" loading="lazy" decoding="async" className="block size-full object-cover" /> : board.name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/** One category as a row of tiles, with its product and post counts and a link to the category page. */
export function CategoryTileRow({ row }: { row: CategoryRow }) {
  if (row.boards.length === 0) return null;
  const id = `home-cat-${row.category}`;
  return (
    <Section variant="home" id={id} title={row.label} sub={categoryRowSub(row)} action={<SeeAll to={`/c/${row.category}`} />} compact>
      <ul aria-label={`${row.label} products`} className={SCROLLER}>
        {row.boards.map((b) => (
          <li key={b.id} className="w-tile shrink-0 snap-start max-md:w-tile-sm lg:w-tile-8up">
            <Link to={`/b/${b.slug}`} className="group block min-w-0 text-ink no-underline">
              <TileLogo board={b} />
              <span className="mt-3 block truncate text-base font-semibold group-hover:text-brand max-md:mt-2">{b.name}</span>
              <span className="block truncate text-sm text-ink-muted">{tileMeta(b)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ------------------------------------------------------------------ following (signed in)

type FollowedItem = { kind: 'board'; board: Board } | { kind: 'hub'; hub: Hub };

/** Signed in: the boards and hubs the viewer follows as a row, with a shortcut to their feed. Left out while they follow nothing. */
export function FollowingRow({ boards, hubs, followed }: { boards: Board[]; hubs: Hub[]; followed: Set<string> | undefined }) {
  const items = useMemo<FollowedItem[]>(() => {
    if (!followed || followed.size === 0) return [];
    const fb: FollowedItem[] = boards
      .filter((b) => isLive(b) && followed.has(followKey('board', b.id)))
      .sort((a, b) => b.post_count - a.post_count || b.follower_count - a.follower_count || a.name.localeCompare(b.name))
      .map((board) => ({ kind: 'board', board }));
    const fh: FollowedItem[] = hubs
      .filter((h) => followed.has(followKey('hub', h.id)))
      .sort((a, b) => b.follower_count - a.follower_count || a.name.localeCompare(b.name))
      .map((hub) => ({ kind: 'hub', hub }));
    return [...fb, ...fh];
  }, [boards, hubs, followed]);

  if (items.length === 0) return null;
  const tile = cx(CARD, CARD_HOVER, 'flex items-center gap-3 p-4 text-ink no-underline');
  return (
    <Section variant="home" id="home-following" title="Following" action={<SeeAll to="/feed?scope=following">Your feed</SeeAll>} compact>
      <ul aria-label="Products you follow" className={SCROLLER}>
        {items.map((item) =>
          item.kind === 'board' ? (
            <li key={`board:${item.board.id}`} className="w-follow-tile shrink-0 snap-start">
              <Link to={`/b/${item.board.slug}`} className={tile}>
                <BoardAvatar name={item.board.name} color={item.board.color} logoSrc={logoSrc(item.board)} size="lg" decorative />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-base font-semibold">{item.board.name}</span>
                  <span className="truncate text-sm text-ink-muted">{tileMeta(item.board)}</span>
                </span>
              </Link>
            </li>
          ) : (
            <li key={`hub:${item.hub.id}`} className="w-follow-tile shrink-0 snap-start">
              <Link to={`/h/${item.hub.slug}`} className={tile}>
                <HubAvatar name={`${item.hub.name} hub`} size="md" boards={item.hub.boards.map((b) => ({ name: b.name, color: b.color, logoSrc: logoSrc(b) }))} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-base font-semibold">{item.hub.name}</span>
                  <span className="truncate text-sm text-ink-muted">{item.hub.boards.length} products</span>
                </span>
              </Link>
            </li>
          ),
        )}
      </ul>
    </Section>
  );
}

// ------------------------------------------------------------------ latest from users

const LATEST_LIMIT = 6;
const LATEST_PHONE = 4;

/** The newest posts across every board, two columns on wide screens. Hidden while there are none. */
export function LatestPostsSection() {
  const { viewer } = useViewer();
  const latest = useHomePosts(60, viewer?.id ?? null);
  const posts = useMemo(() => rankNewPosts(latest.data ?? [], LATEST_LIMIT), [latest.data]);
  if (posts.length === 0) return null;
  return (
    <Section
      variant="home"
      id="home-latest"
      title="Latest from users"
      sub="Bugs, friction and requests, as people post them"
      action={<SeeAll to="/feed">All posts</SeeAll>}
      compact
    >
      <ul aria-label="Latest posts" className="m-0 grid list-none grid-cols-2 gap-3 p-0 max-lg:grid-cols-1">
        {posts.map((p, i) => (
          <li key={p.id} className={cx('min-w-0', i >= LATEST_PHONE && 'max-md:hidden')}>
            <HomePostRow post={p} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ------------------------------------------------------------------ new on publisense

const NEW_LIMIT = 6;

/** The newest live boards, two columns on wide screens, each with Follow. */
export function NewOnPublisenseSection({ boards }: { boards: Board[] }) {
  const now = useMemo(() => new Date(), []);
  const items = useMemo(() => newestBoards(boards, NEW_LIMIT), [boards]);
  const added = useMemo(() => addedWithin(boards, 7, now), [boards, now]);
  if (items.length === 0) return null;
  const sub = added > 0 ? `${added} ${added === 1 ? 'board' : 'boards'} added in the last 7 days, newest first` : 'The newest boards, newest first';
  return (
    <Section variant="home" id="home-new" title="New on Publisense" sub={sub} action={<SeeAll to="/categories" />} compact>
      <ul aria-label="New boards" className={cx(CARD, 'm-0 grid list-none grid-cols-2 gap-x-7 px-5 py-1 max-lg:grid-cols-1 max-md:px-4')}>
        {items.map((b, i) => (
          <li
            key={b.id}
            className={cx(
              'relative flex min-w-0 items-center gap-3 border-line py-4 max-md:py-3',
              i >= 2 ? 'border-t' : i === 1 ? 'max-lg:border-t' : '',
              i >= LATEST_PHONE && 'max-md:hidden',
            )}
          >
            <BoardAvatar name={b.name} color={b.color} logoSrc={logoSrc(b)} size="lg" decorative />
            <div className="min-w-0 flex-1">
              <p className="m-0 flex min-w-0 items-center gap-2 whitespace-nowrap">
                <Link to={`/b/${b.slug}`} className="min-w-0 truncate text-base font-semibold text-ink no-underline after:absolute after:inset-0 hover:text-brand">
                  {b.name}
                </Link>
                <span className="shrink-0 rounded-sm bg-brand-soft px-1 text-xs font-semibold text-brand uppercase">New</span>
                <span className="shrink-0 font-mono text-xs text-ink-muted max-md:hidden">Added {ago(b.created_at, now)}</span>
              </p>
              {b.tagline ? <p className="m-0 truncate text-sm text-ink-muted">{b.tagline}</p> : null}
            </div>
            <FollowScopeButton target="board" id={b.id} name={b.name} size="sm" className="relative z-1 max-sm:h-tap" />
          </li>
        ))}
      </ul>
    </Section>
  );
}
