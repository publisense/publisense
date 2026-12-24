import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  ago,
  compactCount,
  followKey,
  isLive,
  diversifyByBoard,
  formatDate,
  logoSrc,
  plural,
  shortAge,
  summarizeCategories,
  useHomePosts,
  useJustShipped,
  usePostSummary,
  useTopPostsOn,
  useVote,
  useWanted,
  type Board,
  type CategorySummary,
  type Hub,
  type PostSummary,
  type ShippedItem,
} from '../api';
import { BoardCard, CategoryCard, FollowScopeButton, Section, SeeAll } from '../boards/parts';
import { useClaim } from '../claim/ClaimDialog';
import { cx } from '../lib/cx';
import { useViewer } from '../lib/viewer';
import { LoadError } from '../ui/LoadError';
import { useAuthDialog, useRequireAuth } from '../shell/auth';
import { BoardAvatar, Button, HubAvatar, Icon, SkeletonBlock, StatusPill, TabPanel, Tabs, TeamPill, TYPE_META, useToast, type IconName } from '../ui';
import {
  EDITORS_PICK,
  newestBoards,
  pickJustShipped,
  rankNewPosts,
  rankTrendingPosts,
  rankWantedPosts,
  topPostTabs,
  type TopTab,
  type TrendingProducts,
} from './homeData';

/*
 * Sections of Home, in the mockup's order. Signed out shows them all (pages/LandingPage);
 * signed in leaves out the pitch sections (pages/HomePage). Each one decides from
 * real data whether it shows (home/homeData.ts) and renders nothing when it has
 * nothing honest to say. Hairline borders, no shadows, cobalt for actions only,
 * green only on Shipped.
 */

const CARD = 'rounded-lg border border-line bg-card';
const CARD_HOVER = 'transition-colors duration-120 hover:border-line-strong';

// ------------------------------------------------------------------ loading, errors, your products

/** Home's placeholder while boards and hubs load: a heading and a row of board cards. */
export function HomeSkeleton() {
  return (
    <div className="py-9" aria-busy="true">
      <SkeletonBlock className="mb-6 h-4 w-1/4" />
      <div className="flex gap-4 overflow-hidden">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={cx(CARD, 'flex w-board-card shrink-0 flex-col gap-3 p-5 max-md:w-board-card-sm lg:w-board-card-4up')}>
            <div className="flex items-center gap-3">
              <SkeletonBlock className="size-8 rounded-md" />
              <SkeletonBlock className="h-3 w-1/2" />
            </div>
            <SkeletonBlock className="h-3 w-3/4" />
            <SkeletonBlock className="h-3 w-1/3" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function HomeLoadError({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <div className="py-9">
      <LoadError title="We couldn’t load the products" onRetry={onRetry} retrying={retrying} />
    </div>
  );
}

const YOUR_PRODUCTS_LIMIT = 6;

type FollowedItem = { kind: 'board'; board: Board } | { kind: 'hub'; hub: Hub };

/**
 * Signed in: the products and hubs the viewer follows, each linking to its page, with a
 * shortcut to `/feed?scope=following`. Left out while they follow nothing.
 */
export function YourProductsSection({ boards, hubs, followed }: { boards: Board[]; hubs: Hub[]; followed: Set<string> | undefined }) {
  const [expanded, setExpanded] = useState(false);

  const items = useMemo<FollowedItem[]>(() => {
    if (!followed || followed.size === 0) return [];
    const followedBoards: FollowedItem[] = boards
      .filter((b) => isLive(b) && followed.has(followKey('board', b.id)))
      .slice()
      .sort((a, b) => b.post_count - a.post_count || b.follower_count - a.follower_count || a.name.localeCompare(b.name))
      .map((board) => ({ kind: 'board', board }));
    const followedHubs: FollowedItem[] = hubs
      .filter((h) => followed.has(followKey('hub', h.id)))
      .slice()
      .sort((a, b) => b.follower_count - a.follower_count || a.name.localeCompare(b.name))
      .map((hub) => ({ kind: 'hub', hub }));
    return [...followedBoards, ...followedHubs];
  }, [boards, hubs, followed]);

  if (items.length === 0) return null;

  const shown = expanded ? items : items.slice(0, YOUR_PRODUCTS_LIMIT);
  const hiddenCount = items.length - shown.length;
  const tile = cx(CARD, CARD_HOVER, 'flex h-full items-center gap-3 p-4 text-ink no-underline');

  return (
    <Section variant="home" id="home-your-products" title="Your products" action={<SeeAll to="/feed?scope=following">See posts</SeeAll>}>
      <ul aria-label="Your followed products" className="m-0 grid list-none grid-cols-3 gap-4 p-0 max-lg:grid-cols-2 max-sm:grid-cols-1 max-sm:gap-3">
        {shown.map((item) =>
          item.kind === 'board' ? (
            <li key={`board:${item.board.id}`} className="min-w-0">
              <Link to={`/b/${item.board.slug}`} className={tile}>
                <BoardAvatar name={item.board.name} color={item.board.color} logoSrc={logoSrc(item.board)} size="lg" decorative />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-md font-semibold text-ink">{item.board.name}</span>
                  <span className="truncate text-sm text-ink-muted">
                    {item.board.post_count > 0 ? plural(item.board.post_count, 'post') : item.board.tagline}
                  </span>
                </span>
              </Link>
            </li>
          ) : (
            <li key={`hub:${item.hub.id}`} className="min-w-0">
              <Link to={`/h/${item.hub.slug}`} className={tile}>
                <HubAvatar
                  name={`${item.hub.name} hub`}
                  size="md"
                  boards={item.hub.boards.map((b) => ({ name: b.name, color: b.color, logoSrc: logoSrc(b) }))}
                  reserve
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-md font-semibold text-ink">{item.hub.name} hub</span>
                  <span className="truncate text-sm text-ink-muted">{plural(item.hub.boards.length, 'product')}</span>
                </span>
              </Link>
            </li>
          ),
        )}
      </ul>
      {items.length > YOUR_PRODUCTS_LIMIT ? (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="cursor-pointer border-0 bg-transparent p-0 text-sm font-semibold text-ink-secondary hover:text-ink"
          >
            {expanded ? 'Show fewer' : `Show ${hiddenCount} more`}
          </button>
        </div>
      ) : null}
    </Section>
  );
}

// ------------------------------------------------------------------ trending products

export function TrendingProductsSection({ trending }: { trending: TrendingProducts }) {
  if (trending.boards.length === 0) return null;
  return (
    <Section
      variant="home"
      id="home-trending"
      title={trending.thisWeek ? 'Trending this week' : 'Most active'}
      sub={trending.thisWeek ? 'Most new posts in the last 7 days' : 'Most posts so far'}
      action={<SeeAll to="/categories" />}
      compact
    >
      <ul aria-label="Trending products" className="scrollbar-none -mx-1 my-0 flex list-none snap-x snap-mandatory scroll-px-1 gap-4 overflow-x-auto p-1">
        {trending.boards.map((b) => (
          <li key={b.id} className="flex w-board-card shrink-0 snap-start max-md:w-board-card-sm lg:w-board-card-4up">
            <BoardCard board={b} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ------------------------------------------------------------------ top posts and rail

const TAB_LABEL: Record<TopTab, string> = { trending: 'Trending', new: 'New', wanted: 'Most wanted' };

export function TopPostsBand({ boards }: { boards: Board[] }) {
  const { viewer } = useViewer();
  const viewerId = viewer?.id ?? null;
  const latest = useHomePosts(60, viewerId);
  const wanted = useWanted(true, viewerId);
  const [picked, setPicked] = useState<TopTab | null>(null);
  const now = useMemo(() => new Date(), []);

  const lists = useMemo(() => {
    const base = latest.data ?? [];
    const pool = [...base, ...(wanted.data ?? []).filter((w) => !base.some((p) => p.id === w.id))];
    return {
      trending: rankTrendingPosts(pool, now),
      new: rankNewPosts(base),
      wanted: rankWantedPosts(wanted.data ?? []),
    } satisfies Record<TopTab, PostSummary[]>;
  }, [latest.data, wanted.data, now]);
  const tabs = topPostTabs(lists);
  const tab: TopTab = picked && tabs.includes(picked) ? picked : (tabs[0] ?? 'new');

  // While loading, keep the band's shape; once settled with no posts, the list goes and the rail stands alone.
  const loading = latest.isPending;
  const hasPosts = tabs.length > 0;
  const rail = <HomeRail boards={boards} signedIn={Boolean(viewer)} beside={loading || hasPosts} />;
  if (!loading && !hasPosts) {
    return <BandFrame rail={rail} />;
  }

  return (
    <BandFrame rail={rail}>
      {loading ? (
        <PostListSkeleton />
      ) : hasPosts ? (
        <section aria-labelledby="home-posts">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
            <div>
              <h2 id="home-posts" className="m-0 text-xl font-semibold text-ink">
                Top posts
              </h2>
              <p className="m-0 mt-1 text-base text-ink-secondary">What people are reporting and asking for across every board.</p>
            </div>
          </div>
          {tabs.length > 1 ? (
            <Tabs idBase="home-posts" label="Sort posts" value={tab} onChange={setPicked} items={tabs.map((t) => ({ value: t, label: TAB_LABEL[t] }))} className="mb-4" />
          ) : null}
          <TabPanel idBase="home-posts" value={tab}>
            <ul aria-label={`${TAB_LABEL[tab]} posts`} className="m-0 flex list-none flex-col gap-3 p-0">
              {lists[tab].map((p) => (
                <li key={p.id}>
                  <HomePostRow post={p} />
                </li>
              ))}
            </ul>
          </TabPanel>
          <Link
            to="/feed"
            className={cx(CARD, CARD_HOVER, 'mt-3 flex h-8 items-center justify-center text-base font-medium text-ink-secondary no-underline hover:text-ink max-sm:h-tap')}
          >
            Show more posts
          </Link>
        </section>
      ) : null}
    </BandFrame>
  );
}

function BandFrame({ children, rail }: { children?: ReactNode; rail: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-9 py-9 max-sm:py-8 lg:grid-cols-3">
      {children ? <div className="min-w-0 lg:col-span-2">{children}</div> : null}
      <div className={cx('min-w-0', !children && 'lg:col-span-3')}>{rail}</div>
    </div>
  );
}

function PostListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <SkeletonBlock className="h-4 w-1/4" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={cx(CARD, 'flex gap-4 p-4')}>
          <SkeletonBlock className="size-9 rounded-md" />
          <div className="flex flex-1 flex-col gap-2">
            <SkeletonBlock className="h-3 w-2/5" />
            <SkeletonBlock className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** One post: vote box, "Product · Type · 2h" on one line, title, replies and status. */
export function HomePostRow({ post }: { post: PostSummary & { voted?: boolean; following?: boolean } }) {
  const { viewer } = useViewer();
  const requireAuth = useRequireAuth();
  const { toast } = useToast();
  const vote = useVote(viewer?.id ?? null);
  const [optimistic, setOptimistic] = useState(false);

  useEffect(() => {
    if (viewer && optimistic) setOptimistic(false);
  }, [viewer, optimistic]);

  const b = post.board;
  const voted = Boolean(post.voted) || optimistic;
  const count = post.vote_count + (optimistic && !post.voted ? 1 : 0);
  return (
    <article className={cx(CARD, CARD_HOVER, 'relative flex gap-4 p-4 max-sm:gap-3 max-sm:p-3')}>
      <button
        type="button"
        aria-pressed={voted}
        aria-label={`${voted ? 'Remove upvote' : 'Upvote'}, ${count} ${count === 1 ? 'vote' : 'votes'}`}
        onClick={() => {
          if (!viewer) {
            setOptimistic(true);
            const revert = () => setOptimistic(false);
            requireAuth('upvote', {
              pendingAction: { type: 'upvote', postId: post.id },
              onCancel: revert,
              onPendingClose: revert,
            });
            return;
          }
          const on = !post.voted;
          vote.mutate(
            { post, on },
            {
              onSuccess: () => {
                if (on && !post.following) toast('Upvoted · you’ll get updates on this post');
              },
              onError: (e) => toast(e instanceof Error ? e.message : 'We couldn’t save your upvote. Try again.'),
            },
          );
        }}
        className={cx(
          'relative z-1 flex w-9 shrink-0 cursor-pointer flex-col items-center gap-1 self-start rounded-md border py-2 font-mono text-xs font-medium transition-colors duration-120 max-sm:min-h-tap max-sm:w-tap max-sm:justify-center',
          voted ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-card text-ink-secondary hover:border-line-strong',
        )}
      >
        <Icon name="arrow-up" size={16} strokeWidth={1.8} />
        {count > 0 ? <span className="tabular-nums">{compactCount(count)}</span> : null}
      </button>
      <div className="min-w-0 flex-1">
        <p className="m-0 flex min-w-0 items-center gap-2 text-sm whitespace-nowrap text-ink-muted">
          {b ? <BoardAvatar name={b.name} color={b.color} logoSrc={logoSrc(b)} size="xs" decorative /> : null}
          <span className="min-w-0 truncate font-medium text-ink-secondary">{b?.name ?? 'Unknown product'}</span>
          <span aria-hidden="true">·</span>
          <span className="min-w-0 truncate">{TYPE_META[post.type].label}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{shortAge(post.created_at)}</span>
        </p>
        <h3 className="m-0 mt-2 line-clamp-2 text-md font-medium text-ink wrap-anywhere">
          <Link to={`/post/${post.id}`} className="text-ink no-underline after:absolute after:inset-0 hover:text-brand">
            {post.title}
          </Link>
        </h3>
        {post.reply_count > 0 || post.status !== 'open' ? (
          <div className="mt-3 flex items-center gap-3">
            {post.reply_count > 0 ? (
              <span aria-label={plural(post.reply_count, 'reply', 'replies')} className="inline-flex items-center gap-1 font-mono text-xs text-ink-muted tabular-nums">
                <Icon name="reply" size={14} />
                {compactCount(post.reply_count)}
              </span>
            ) : null}
            {post.status !== 'open' ? <StatusPill status={post.status} /> : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

/**
 * The rail beside Top posts. Members already get the weekly digest, so it offers the
 * sign-up only signed out. Beside the list it drops to line up with the first post and
 * sticks; standing alone (no posts) it sits at the top of the band.
 */
function HomeRail({ boards, signedIn, beside }: { boards: Board[]; signedIn: boolean; beside: boolean }) {
  return (
    <aside aria-label="More on Publisense" className={cx('grid grid-cols-1 gap-4 md:max-lg:grid-cols-2', beside && 'lg:sticky lg:top-rail-top lg:pt-10')}>
      <NewBoardsCard boards={boards} />
      <EditorsPickCard />
      {signedIn ? null : <DigestCard />}
    </aside>
  );
}

function NewBoardsCard({ boards }: { boards: Board[] }) {
  const items = useMemo(() => newestBoards(boards, 4), [boards]);
  const now = useMemo(() => new Date(), []);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="home-new" className={cx(CARD, 'p-5 md:max-lg:row-span-2')}>
      <h3 id="home-new" className="m-0 mb-2 text-md font-semibold text-ink">
        New on Publisense
      </h3>
      <ul className="m-0 list-none p-0">
        {items.map((b) => {
          return (
            <li key={b.id} className="relative flex items-center gap-3 border-t border-line py-3 first:border-t-0">
              <BoardAvatar name={b.name} color={b.color} logoSrc={logoSrc(b)} size="md" decorative />
              <div className="min-w-0 flex-1">
                <p className="m-0 flex flex-wrap items-baseline gap-x-2 text-base">
                  <Link to={`/b/${b.slug}`} className="font-medium text-ink no-underline after:absolute after:inset-0 hover:text-brand">
                    {b.name}
                  </Link>
                  <span className="font-mono text-xs text-ink-muted">Added {ago(b.created_at, now)}</span>
                </p>
                {b.tagline ? <p className="m-0 line-clamp-2 text-sm text-ink-muted">{b.tagline}</p> : null}
              </div>
              <FollowScopeButton target="board" id={b.id} name={b.name} size="sm" className="relative z-1 max-sm:h-tap" />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Renders only when a pick is configured (homeData EDITORS_PICK) and the post is still live. */
function EditorsPickCard() {
  const pick = EDITORS_PICK;
  const post = usePostSummary(pick?.postId ?? null);
  if (!pick || !post.data) return null;
  const p = post.data;
  const counts = [p.vote_count > 0 ? plural(p.vote_count, 'vote') : '', p.reply_count > 0 ? plural(p.reply_count, 'reply', 'replies') : ''].filter(Boolean).join(' · ');
  return (
    <section aria-labelledby="home-pick" className="rounded-lg border border-line bg-subtle p-5">
      <p className="m-0 mb-1 text-xs font-medium text-ink-muted uppercase">Editor’s pick</p>
      <h3 id="home-pick" className="m-0 text-md font-semibold text-ink">
        {pick.title}
      </h3>
      <Link to={`/post/${p.id}`} className={cx(CARD, CARD_HOVER, 'mt-4 block p-4 no-underline')}>
        <span className="flex items-center gap-2 text-sm text-ink-muted">
          {p.board ? <BoardAvatar name={p.board.name} color={p.board.color} logoSrc={logoSrc(p.board)} size="xs" decorative /> : null}
          <span className="font-medium text-ink-secondary">{p.board?.name}</span> · {TYPE_META[p.type].label}
        </span>
        <strong className="mt-2 block text-base font-medium text-ink">{p.title}</strong>
        {counts ? <span className="mt-2 block font-mono text-xs text-ink-muted">{counts}</span> : null}
      </Link>
      {pick.note ? <p className="m-0 mt-3 text-sm text-ink-secondary">{pick.note}</p> : null}
    </section>
  );
}

/**
 * The weekly digest is a member email (0070: on by default, Shipped and Rising on the
 * boards you follow). There is no email-only list to join signed out, so the card
 * offers the free account that gets it instead of an email field.
 */
function DigestCard() {
  const { openAuth } = useAuthDialog();
  return (
    <section aria-labelledby="home-digest" className={cx(CARD, 'p-5')}>
      <h3 id="home-digest" className="m-0 text-md font-semibold text-ink">
        Get the weekly digest
      </h3>
      <p className="m-0 mt-1 text-base text-ink-secondary">What shipped and what’s rising on the boards you follow, every Monday.</p>
      <Button className="mt-4 max-sm:h-tap" onClick={() => openAuth('signup', 'get the weekly digest')}>
        Sign up free
      </Button>
      <p className="m-0 mt-3 text-sm text-ink-muted">Unsubscribe anytime.</p>
    </section>
  );
}

// ------------------------------------------------------------------ just shipped

export function JustShippedSection() {
  const shipped = useJustShipped(90);
  const now = useMemo(() => new Date(), []);
  const pick = useMemo(() => pickJustShipped(shipped.data ?? [], now), [shipped.data, now]);
  if (!pick) return null;
  return (
    <div className="my-9 rounded-lg border border-line bg-subtle px-7 max-sm:-mx-1 max-sm:px-4">
      <Section variant="home" id="home-shipped" title="Just shipped" sub={`Requests teams delivered in the last ${pick.days} days`}>
        <ul aria-label="Just shipped" className="m-0 grid list-none grid-cols-3 gap-4 p-0 max-lg:grid-cols-2 max-md:grid-cols-1">
          {pick.items.map((item) => (
            <li key={item.post.id} className="flex">
              <ShippedCard item={item} now={now} />
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

function ShippedCard({ item, now }: { item: ShippedItem; now: Date }) {
  const { post, note } = item;
  const b = post.board;
  return (
    <article className={cx(CARD, CARD_HOVER, 'relative flex w-full flex-col gap-4 p-5')}>
      <div className="flex items-center justify-between gap-3">
        <StatusPill status="shipped" />
        <span className="font-mono text-xs text-ink-muted">{formatDate(item.shipped_at, now)}</span>
      </div>
      <h3 className="m-0 text-md font-medium text-ink wrap-anywhere">
        <Link to={`/post/${post.id}`} className="text-ink no-underline after:absolute after:inset-0 hover:text-brand">
          {post.title}
        </Link>
      </h3>
      <div className="flex items-center gap-2 text-base text-ink-secondary">
        {b ? <BoardAvatar name={b.name} color={b.color} logoSrc={logoSrc(b)} size="xs" decorative /> : null}
        <span className="min-w-0 truncate">{b?.name ?? 'Unknown product'}</span>
        {post.vote_count > 0 ? <span className="ml-auto font-mono text-xs text-ink-muted">{plural(post.vote_count, 'vote')}</span> : null}
      </div>
      {note ? (
        <blockquote className="m-0 mt-auto border-l-2 border-line-strong py-1 pl-4">
          <p className="m-0 line-clamp-3 text-base text-ink-secondary">“{note}”</p>
          <footer className="mt-2 flex items-center gap-2 text-sm font-medium text-ink">
            {b?.name} <TeamPill />
          </footer>
        </blockquote>
      ) : null}
    </article>
  );
}

// ------------------------------------------------------------------ categories

export function CategoriesSection({ boards }: { boards: Board[] }) {
  const tiles = useMemo(() => summarizeCategories(boards, { order: 'size' }), [boards]);
  if (tiles.length === 0) return null;
  return (
    <Section variant="home" id="home-categories" title="Browse by category" sub="Find the boards for the tools you rely on." action={<SeeAll to="/categories" />}>
      <ul aria-label="Categories" className="m-0 grid list-none grid-cols-4 gap-4 p-0 max-lg:grid-cols-3 max-md:grid-cols-2 max-md:gap-3">
        {tiles.slice(0, 8).map((t) => (
          <li key={t.category} className="flex">
            <CategoryCard category={t} />
          </li>
        ))}
      </ul>
      <CategorySpotlight tiles={tiles.slice(0, 4)} />
    </Section>
  );
}

function CategorySpotlight({ tiles }: { tiles: CategorySummary[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const tile = tiles.find((t) => t.category === picked) ?? tiles[0];
  const posts = useTopPostsOn(tile?.boardIds ?? [], 12, Boolean(tile));
  if (!tile) return null;
  // Spread across products so one busy board does not fill the column.
  const postList = diversifyByBoard(posts.data ?? [], 3, 1);
  return (
    <section aria-labelledby="home-spotlight" className={cx(CARD, 'mt-6 px-7 pt-6 pb-7 max-sm:px-4 max-sm:pt-4 max-sm:pb-5')}>
      <p id="home-spotlight" className="m-0 mb-1 text-xs font-medium text-ink-muted uppercase">
        Category spotlight
      </p>
      {tiles.length > 1 ? (
        <Tabs
          idBase="home-spotlight"
          label="Spotlight category"
          value={tile.category}
          onChange={(v) => setPicked(v)}
          items={tiles.map((t) => ({ value: t.category, label: t.label }))}
        />
      ) : (
        <h3 className="m-0 text-md font-semibold text-ink">{tile.label}</h3>
      )}
      <TabPanel idBase="home-spotlight" value={tile.category}>
        <div className={cx('mt-5 flex flex-col gap-7', postList.length > 0 && 'md:grid md:grid-cols-12 md:gap-9')}>
          <div className={cx('min-w-0', postList.length > 0 && 'md:col-span-5')}>
            <p className="m-0 mb-2 text-sm text-ink-muted">Top products</p>
            <ul className="m-0 list-none p-0">
              {tile.top.map((b) => (
                <li key={b.id} className="relative flex items-center gap-3 border-t border-line py-3 text-base first:border-t-0">
                  <BoardAvatar name={b.name} color={b.color} logoSrc={logoSrc(b)} size="md" decorative />
                  <Link to={`/b/${b.slug}`} className="min-w-0 truncate font-medium text-ink no-underline after:absolute after:inset-0 hover:text-brand">
                    {b.name}
                  </Link>
                  {b.post_count > 0 ? <span className="ml-auto font-mono text-xs text-ink-muted">{plural(b.post_count, 'post')}</span> : null}
                </li>
              ))}
            </ul>
          </div>
          {postList.length > 0 ? (
            <div className="min-w-0 md:col-span-7">
              <p className="m-0 mb-2 text-sm text-ink-muted">Top posts</p>
              <ul className="m-0 list-none p-0">
                {postList.map((p) => (
                  <li key={p.id} className="relative flex items-center gap-4 border-t border-line py-3 first:border-t-0">
                    <Link to={`/post/${p.id}`} className="min-w-0 flex-1 text-base font-medium text-ink no-underline after:absolute after:inset-0 hover:text-brand">
                      <span className="line-clamp-2">{p.title}</span>
                      <span className="block text-sm font-normal text-ink-muted">{p.board?.name}</span>
                    </Link>
                    {p.vote_count > 0 ? (
                      <span className="inline-flex h-6 shrink-0 items-center rounded-sm border border-line px-2 font-mono text-xs text-ink-secondary">
                        {compactCount(p.vote_count)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </TabPanel>
    </section>
  );
}

// ------------------------------------------------------------------ companies

export function CompaniesSection({ hubs }: { hubs: Hub[] }) {
  if (hubs.length === 0) return null;
  return (
    <Section variant="home" id="home-companies" title="Companies" sub="Every product from the teams behind them" compact>
      <ul aria-label="Companies" className="m-0 grid list-none grid-cols-3 gap-4 p-0 max-lg:grid-cols-2 max-sm:gap-3">
        {hubs.map((h) => {
          const posts = h.boards.reduce((n, b) => n + b.post_count, 0);
          // Four logos, three on phones; the "+N" chip counts whatever is not shown at that width.
          const wide = h.boards.length - 4;
          const narrow = h.boards.length - 3;
          return (
            <li key={h.id} className="flex min-w-0">
              <Link to={`/h/${h.slug}`} className={cx(CARD, CARD_HOVER, 'group flex w-full min-w-0 flex-col gap-7 p-5 text-ink no-underline max-sm:gap-4 max-sm:p-4')}>
                <span className="flex gap-2" aria-hidden="true">
                  {h.boards.slice(0, 4).map((b, i) => (
                    <BoardAvatar key={b.id} name={b.name} color={b.color} logoSrc={logoSrc(b)} size="lg" decorative className={i === 3 ? 'max-sm:hidden' : undefined} />
                  ))}
                  {wide > 0 ? (
                    <span className="grid size-8 shrink-0 place-items-center rounded-md border border-line bg-subtle font-mono text-sm text-ink-secondary max-sm:hidden">+{wide}</span>
                  ) : null}
                  {narrow > 0 ? (
                    <span className="hidden size-8 shrink-0 place-items-center rounded-md border border-line bg-subtle font-mono text-sm text-ink-secondary max-sm:grid">+{narrow}</span>
                  ) : null}
                </span>
                <span className="flex items-end justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-md font-semibold">{h.name}</span>
                    <span className="block truncate font-mono text-xs text-ink-muted">
                      {[plural(h.boards.length, 'product'), posts > 0 ? `${compactCount(posts)} ${posts === 1 ? 'post' : 'posts'}` : ''].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="text-ink-muted transition-colors duration-120 group-hover:text-brand max-sm:hidden">
                    <Icon name="arrow-right" size={16} />
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

// ------------------------------------------------------------------ how it works and for teams

const HOW: Array<{ icon: IconName; title: string; body: string }> = [
  { icon: 'edit', title: 'Post', body: 'Report a bug, request a feature, or flag friction on any product’s board.' },
  { icon: 'arrow-up', title: 'Upvote', body: 'The most wanted requests rise to the top, so teams see what matters.' },
  { icon: 'bell', title: 'See what ships', body: 'Follow a post and get notified when the team plans or ships it.' },
];

export function HowItWorksSection() {
  return (
    <div className="my-9 rounded-lg border border-line bg-subtle px-7 max-sm:-mx-1 max-sm:px-4">
      <Section variant="home" id="home-how" title="How it works" sub="One place to tell a product team what needs fixing.">
        <ul className="m-0 grid list-none grid-cols-3 gap-9 p-0 max-md:grid-cols-1 max-md:gap-7">
          {HOW.map((h) => (
            <li key={h.title}>
              <span className="mb-4 grid size-8 place-items-center rounded-md border border-line bg-card text-ink">
                <Icon name={h.icon} size={20} strokeWidth={1.6} />
              </span>
              <h3 className="m-0 mb-1 text-md font-semibold text-ink">{h.title}</h3>
              <p className="m-0 text-base text-ink-secondary">{h.body}</p>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

const PREVIEW: Array<{ status: 'planned' | 'in_progress' | 'shipped'; items: string[] }> = [
  { status: 'planned', items: ['Dark mode for the dashboard', 'Bulk edit from the list view'] },
  { status: 'in_progress', items: ['Offline mode for the iOS app', 'Open comments at the newest one'] },
  { status: 'shipped', items: ['Export any view to CSV', 'Sign in with SSO'] },
];

export function ForTeamsSection() {
  const { openClaim } = useClaim();
  return (
    <section aria-labelledby="home-teams" className="py-9 max-sm:py-8">
      <div className={cx(CARD, 'grid grid-cols-12 overflow-hidden')}>
        <div className="col-span-5 flex flex-col justify-center p-9 max-md:col-span-12 max-sm:px-4 max-sm:py-7">
          <p className="m-0 mb-1 text-xs font-medium text-ink-muted uppercase">For teams</p>
          <h2 id="home-teams" className="m-0 text-section font-semibold text-ink">
            Is your product here?
          </h2>
          <p className="m-0 mt-3 max-w-dialog text-md text-ink-secondary">Claim your board to reply as your team, set statuses, and publish a roadmap and changelog.</p>
          <div className="mt-7 flex flex-wrap gap-2">
            <Button onClick={() => openClaim()} className="max-sm:h-tap">
              Claim your board
            </Button>
            <Link
              to="/teams"
              className="inline-flex h-8 items-center gap-1 rounded-md px-4 text-base font-semibold text-ink-secondary no-underline transition-colors duration-120 hover:bg-subtle hover:text-ink max-sm:h-tap"
            >
              Learn more <Icon name="arrow-right" size={14} />
            </Link>
          </div>
        </div>
        {/* An illustration of a claimed board, not real data: sample titles, no counts. */}
        <div role="img" aria-label="Preview of a claimed board" className="col-span-7 flex flex-col gap-4 border-l border-line bg-subtle p-8 max-md:col-span-12 max-md:border-t max-md:border-l-0 max-sm:px-4 max-sm:py-7">
          <div aria-hidden="true" className={cx(CARD, 'p-5')}>
            <div className="flex items-center gap-3 text-md">
              <BoardAvatar name="Your product" size="lg" decorative />
              <b className="font-semibold text-ink">Your product</b>
              <TeamPill />
            </div>
            <div className="mt-4 flex gap-5 border-b border-line text-sm text-ink-muted">
              <span className="-mb-px border-b-2 border-transparent pb-2">Feedback</span>
              <span className="-mb-px border-b-2 border-brand pb-2 text-ink">Roadmap</span>
              <span className="-mb-px border-b-2 border-transparent pb-2">Changelog</span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 max-sm:grid-cols-1">
              {PREVIEW.map((col) => (
                <div key={col.status} className="flex flex-col gap-2">
                  <span>
                    <StatusPill status={col.status} />
                  </span>
                  {col.items.map((t) => (
                    <span key={t} className="rounded-md border border-line p-3 text-sm font-medium text-ink">
                      {t}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
