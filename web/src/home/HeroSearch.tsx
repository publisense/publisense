import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  clearRecentSearches,
  forgetSearch,
  logoSrc,
  loggableSearchTerm,
  matchCatalogue,
  readRecentSearches,
  recordEvent,
  rememberSearch,
  SEARCH_MIN,
  useSearch,
  type Board,
  type Hub,
} from '../api';
import { cx } from '../lib/cx';
import { stepActive } from '../lib/listbox';
import { useDebounced } from '../lib/useDebounced';
import { useAddProduct } from '../products/AddProductDialog';
import { BoardAvatar, Icon } from '../ui';
import { highlightParts, popularBoards } from './homeData';

/**
 * The signed-out Home's hero search (approved mockup): an inline combobox with its
 * own dropdown, not the command palette. Empty, it lists this device's recent
 * searches (clear all, or remove one) and otherwise popular products. Typing shows up
 * to three products and three posts with the match in bold, a "Search for “q”" row
 * and, when no product matches, "Can't find it? Add “q” as a product". Up/Down move,
 * Enter picks (or searches), Escape closes.
 *
 * It shares its matching with the search palette (shell/SearchWell): products are
 * ranked by the same matchCatalogue the palette's useSearch runs (here on the client,
 * against the catalogue already loaded, so they show without waiting), posts come from
 * that same useSearch, and arrow keys move through options with the same stepActive.
 */
const MAX_PRODUCTS = 3;
const MAX_POSTS = 3;

interface Option {
  key: string;
  run: () => void;
  render: (active: boolean) => ReactNode;
  group: 'recent' | 'popular' | 'products' | 'posts' | 'actions';
  onRemove?: () => void;
}

export function HeroSearch({ boards, hubs }: { boards: Board[]; hubs: Hub[] }) {
  const navigate = useNavigate();
  const addProduct = useAddProduct();
  const id = useId();
  const listId = `${id}suggestions`;
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const term = q.trim();
  const debounced = useDebounced(term, 180);
  const posts = useSearch(debounced, null, { postLimit: MAX_POSTS, keepPrevious: true });

  useEffect(() => setRecent(readRecentSearches()), []);

  // Close on a click or tap outside.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const popular = useMemo(() => popularBoards(boards, 4), [boards]);
  const products = useMemo(() => (term ? matchCatalogue(term, boards, hubs).boards.slice(0, MAX_PRODUCTS) : []), [term, boards, hubs]);
  const postHits = term.length >= SEARCH_MIN && debounced === term ? (posts.data?.posts ?? []).slice(0, MAX_POSTS) : [];

  const search = (value: string) => {
    const v = value.trim();
    if (!v) return;
    setRecent(rememberSearch(v));
    const logged = loggableSearchTerm(v);
    recordEvent('search_click', logged ? { meta: { q: logged } } : undefined);
    setOpen(false);
    navigate(`/search?q=${encodeURIComponent(v)}`);
  };

  const fill = (value: string) => {
    setQ(value);
    setActive(-1);
    setOpen(true);
    inputRef.current?.focus();
  };

  const options: Option[] = [];
  if (!term) {
    if (recent.length > 0) {
      for (const r of recent) {
        options.push({
          key: `recent:${r}`,
          group: 'recent',
          run: () => fill(r),
          onRemove: () => setRecent(forgetSearch(r)),
          render: () => (
            <>
              <Icon name="clock" size={16} className="shrink-0 text-ink-muted" />
              <span className="min-w-0 flex-1 truncate">{r}</span>
            </>
          ),
        });
      }
    } else {
      for (const b of popular) {
        options.push({
          key: `popular:${b.id}`,
          group: 'popular',
          run: () => fill(b.name),
          render: () => (
            <>
              <Icon name="trending" size={16} className="shrink-0 text-ink-muted" />
              <span className="min-w-0 flex-1 truncate">{b.name}</span>
            </>
          ),
        });
      }
    }
  } else {
    for (const b of products) {
      options.push({
        key: `product:${b.id}`,
        group: 'products',
        run: () => {
          setRecent(rememberSearch(term));
          setOpen(false);
          navigate(`/b/${b.slug}`);
        },
        render: () => (
          <>
            <BoardAvatar name={b.name} color={b.color} logoSrc={logoSrc(b)} size="md" decorative />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">
                <Marked text={b.name} q={term} />
              </span>
              {b.tagline ? (
                <span className="truncate text-sm text-ink-muted">
                  <Marked text={b.tagline} q={term} />
                </span>
              ) : null}
            </span>
          </>
        ),
      });
    }
    for (const p of postHits) {
      options.push({
        key: `post:${p.id}`,
        group: 'posts',
        run: () => {
          setRecent(rememberSearch(term));
          setOpen(false);
          navigate(`/post/${p.id}`);
        },
        render: () => (
          <>
            <Icon name="messages" size={16} className="shrink-0 text-ink-muted" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">
                <Marked text={p.title} q={term} />
              </span>
              <span className="truncate text-sm text-ink-muted">{p.board?.name ?? 'Unknown product'}</span>
            </span>
          </>
        ),
      });
    }
    options.push({
      key: 'search',
      group: 'actions',
      run: () => search(term),
      render: () => (
        <>
          <Icon name="search" size={16} className="shrink-0 text-ink-muted" />
          <span className="min-w-0 flex-1 truncate text-ink-secondary">Search for “{term}”</span>
        </>
      ),
    });
    if (products.length === 0 && addProduct) {
      options.push({
        key: 'add',
        group: 'actions',
        run: () => {
          setOpen(false);
          addProduct.openAddProduct({ prefill: term });
        },
        render: () => (
          <>
            <Icon name="plus" size={16} className="shrink-0 text-ink-muted" />
            <span className="min-w-0 flex-1 truncate text-ink-secondary">
              Can’t find it? <span className="font-medium text-brand">Add “{term}” as a product</span>
            </span>
          </>
        ),
      });
    }
  }

  const shown = open && options.length > 0;
  const activeKey = shown && active >= 0 ? options[active]?.key : undefined;
  const optionId = (key: string) => `${id}-opt-${key.replace(/[^a-zA-Z0-9-]/g, '_')}`;

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => stepActive(i, d, options.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const opt = shown && active >= 0 ? options[active] : undefined;
      if (opt) opt.run();
      else search(term);
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      }
    }
  };

  const groupTitle: Record<Option['group'], string | null> = {
    recent: 'Recent searches',
    popular: 'Popular searches',
    products: 'Products',
    posts: 'Posts',
    actions: null,
  };
  const groups = (['recent', 'popular', 'products', 'posts', 'actions'] as const).filter((g) => options.some((o) => o.group === g));

  return (
    <div ref={boxRef} className="relative w-full text-left">
      <div
        className={cx(
          'flex h-hero-bar w-full items-center gap-3 rounded-lg border bg-card pr-2 pl-5 transition-colors duration-120 max-sm:pl-4',
          shown ? 'border-brand' : 'border-line-strong hover:border-ink-muted focus-within:border-brand',
        )}
      >
        <Icon name="search" size={20} className="shrink-0 text-ink-muted" />
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          role="combobox"
          aria-label="Search products or posts"
          aria-autocomplete="list"
          aria-expanded={shown}
          aria-controls={listId}
          aria-activedescendant={activeKey ? optionId(activeKey) : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search products or posts…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-md text-ink outline-none focus-visible:outline-none"
        />
        {q ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQ('');
              setActive(-1);
              inputRef.current?.focus();
            }}
            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-pill border-0 bg-transparent text-ink-muted transition-colors duration-120 hover:bg-subtle hover:text-ink-secondary max-sm:size-tap"
          >
            <Icon name="close" size={14} strokeWidth={2} />
          </button>
        ) : null}
        <button
          type="button"
          aria-label="Search"
          onClick={() => search(term)}
          className="inline-flex h-hero-btn shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border-0 bg-brand px-5 text-base font-semibold text-on-brand transition-colors duration-120 hover:bg-brand-hover max-sm:h-tap max-sm:w-tap max-sm:px-0"
        >
          <span className="max-sm:hidden">Search</span>
          <span className="hidden max-sm:inline-flex">
            <Icon name="arrow-right" size={18} strokeWidth={2} />
          </span>
        </button>
      </div>
      <div
        id={listId}
        role="listbox"
        aria-label="Suggestions"
        hidden={!shown}
        className="absolute inset-x-0 top-full z-30 mt-2 max-h-dialog overflow-y-auto rounded-lg border border-line bg-card p-2 animate-rise-in"
      >
        {groups.map((g) => {
          const title = groupTitle[g];
          return (
            <div key={g} role="group" aria-label={title ?? 'Search actions'} className={cx(g === 'actions' && 'mt-1 border-t border-line pt-1')}>
              {title ? (
                <div className="flex items-center justify-between gap-3 px-3 pt-2 pb-1">
                  <span className="text-xs font-medium text-ink-muted uppercase">{title}</span>
                  {g === 'recent' ? (
                    <button
                      type="button"
                      onClick={() => {
                        clearRecentSearches();
                        setRecent([]);
                        inputRef.current?.focus();
                      }}
                      className="cursor-pointer rounded-sm border-0 bg-transparent px-1 py-1 text-sm text-ink-muted hover:text-ink hover:underline max-sm:min-h-tap"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              ) : null}
              {options
                .map((o, i) => ({ o, i }))
                .filter(({ o }) => o.group === g)
                .map(({ o, i }) => (
                  <div
                    key={o.key}
                    id={optionId(o.key)}
                    role="option"
                    aria-selected={i === active}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => o.run()}
                    className={cx(
                      'group flex min-h-8 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-base text-ink max-sm:min-h-tap',
                      i === active ? 'bg-subtle' : 'hover:bg-subtle',
                    )}
                  >
                    {o.render(i === active)}
                    {o.onRemove ? (
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label={`Remove ${o.key.slice('recent:'.length)}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          o.onRemove?.();
                          setActive(-1);
                          inputRef.current?.focus();
                        }}
                        className={cx(
                          'grid size-6 shrink-0 cursor-pointer place-items-center rounded-sm border-0 bg-transparent text-ink-muted hover:bg-elevated hover:text-ink max-sm:size-tap pointer-coarse:opacity-100',
                          i === active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
                        )}
                      >
                        <Icon name="close" size={13} strokeWidth={2} />
                      </button>
                    ) : null}
                  </div>
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Marked({ text, q }: { text: string; q: string }) {
  return (
    <>
      {highlightParts(text, q).map((p, i) =>
        p.match ? (
          <b key={i} className="font-semibold text-ink">
            {p.text}
          </b>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/**
 * "Popular:" chips under Home's search: the busiest live products, linking to their
 * boards. Left out when fewer than three would show. On phones the row scrolls
 * sideways, bleeding to the canvas edge.
 */
export function PopularChips({ boards }: { boards: Board[] }) {
  const chips = useMemo(() => popularBoards(boards, 7), [boards]);
  if (chips.length < 3) return null;
  return (
    <div className="mt-5 flex w-full flex-wrap items-center justify-center gap-2 text-sm text-ink-muted max-md:-mx-3 max-md:w-auto max-md:self-stretch max-md:flex-nowrap max-md:justify-start max-md:overflow-x-auto max-md:px-3 scrollbar-none">
      <span className="shrink-0">Popular:</span>
      {chips.map((b) => (
        <Link
          key={b.id}
          to={`/b/${b.slug}`}
          className="inline-flex h-7 shrink-0 items-center gap-2 rounded-pill border border-line pr-3 pl-1 whitespace-nowrap text-ink-secondary no-underline transition-colors duration-120 hover:border-line-strong hover:text-ink max-md:h-tap"
        >
          <BoardAvatar name={b.name} color={b.color} logoSrc={logoSrc(b)} size="xs" loading="eager" decorative className="rounded-pill" />
          {b.name}
        </Link>
      ))}
    </div>
  );
}
