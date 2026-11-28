import { decodeEntities } from '../format.ts';
import { cached, type FetchOptions, HttpError, host } from '../host.ts';
import type { Release } from '../types.ts';

/** WordPress sites whose posts play MP3 files in the browser, all laid out the same way. */
export interface Site {
  /** Part of the book id; Golden Audiobooks has none (its ids predate the others). */
  key: string;
  name: string;
  api: string;
}

const site = (key: string, name: string, domain: string): Site => ({
  key,
  name,
  api: `https://${domain}/wp-json/wp/v2`,
});

/** In order of preference when the same book is on several. */
export const SITES: Site[] = [
  site('', 'Golden Audiobooks', 'goldenaudiobooks.com'),
  site('full', 'Full Length Audiobooks', 'fulllengthaudiobooks.com'),
  site('hot', 'Hot Audiobooks', 'hotaudiobooks.com'),
  site('book', 'Book Audiobooks', 'bookaudiobooks.com'),
];

export const PAGE = 20;

export const goldId = (s: Site, post: number | string) =>
  s.key ? `gold:${s.key}:${post}` : `gold:${post}`;

export function postOf(id: string): { site: Site; post: string } | undefined {
  const m = id.match(/^gold:(?:(\w+):)?(\d+)$/);
  const found = m && SITES.find((s) => s.key === (m[1] ?? ''));
  const post = m?.[2];
  return found && post ? { site: found, post } : undefined;
}

/**
 * "Andy Weir – Project Hail Mary Audiobook" or "Ilium Audiobook by Dan Simmons" → title and
 * author; "… Audiobook (Stephen Fry)" names the narrator.
 */
export function splitTitle(raw: string): { title: string; author?: string; narrator?: string } {
  const full = decodeEntities(raw).replace(/\s+/g, ' ');
  const word = full.match(/\s+(?:audio ?books?|audibook)\b(.*)$/i);
  const tail = word?.[1] ?? '';
  const name = word ? full.slice(0, word.index).trim() : full.trim();
  const narrator = tail.match(/^\s*\(([^)]+)\)/)?.[1];
  const by = tail.match(/^\s*by\s+(.+?)\s*$/i)?.[1];
  const at = name.indexOf(' – ');
  const parts =
    at > 0
      ? { author: name.slice(0, at), title: name.slice(at + 3) }
      : by
        ? { title: name, author: by }
        : { title: name };
  return narrator ? { ...parts, narrator } : parts;
}

interface Post {
  id: number;
  title: { rendered: string };
  featured_media: number;
  date?: string;
}

async function getPage<T>(s: Site, path: string, query: FetchOptions['query']) {
  const url = `${s.api}/${path}`;
  const res = await host.fetch(url, { query });
  if (!res.ok) throw new HttpError(res.status, url, res.text);
  // Header names may come in any case.
  const pages = Object.entries(res.headers).find(([k]) => k.toLowerCase() === 'x-wp-totalpages');
  return { items: JSON.parse(res.text) as T[], pages: Number(pages?.[1] ?? 1) };
}

/** One site's posts newest first, or those whose title has the search words; page starts at 1. */
export function listPosts(s: Site, page: number, search?: string) {
  const query = search ? { search, search_columns: 'post_title' } : {};
  return cached(`gold:list:${s.key}:${search ?? ''}:${page}`, 3600, async () => {
    const { items, pages } = await getPage<Post>(s, 'posts', {
      ...query,
      page,
      per_page: PAGE,
      _fields: 'id,title,featured_media,date',
    });
    // Covers in one small request; embedding them makes the answer a hundred times larger.
    const ids = items.map((p) => p.featured_media).filter((id) => id > 0);
    const media = ids.length
      ? (
          await getPage<{ id: number; source_url: string }>(s, 'media', {
            include: ids.join(','),
            per_page: PAGE,
            _fields: 'id,source_url',
          })
        ).items
      : [];
    const releases: Release[] = items.map((p) => ({
      id: goldId(s, p.id),
      ...splitTitle(p.title.rendered),
      source: s.name,
      poster: media.find((m) => m.id === p.featured_media)?.source_url,
      added: p.date,
    }));
    return { releases, hasMore: page < pages };
  });
}

/** Every site at once; a site that fails is left out unless all do. */
export async function listAll(page: number, search?: string) {
  const settled = await Promise.allSettled(SITES.map((s) => listPosts(s, page, search)));
  const done = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (done.length === 0) throw (settled[0] as PromiseRejectedResult).reason;
  return {
    perSite: done.map((d) => d.releases),
    hasMore: done.some((d) => d.hasMore),
    complete: done.length === SITES.length,
  };
}

const plain = (s?: string) => (s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The sites copy each other's posts: keep the first of each author and title. */
export function withoutCopies(releases: Release[]): Release[] {
  const seen = new Set<string>();
  return releases.filter((r) => {
    const key = `${plain(r.author)}|${plain(r.title)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface GoldenBook {
  title: string;
  author?: string;
  narrator?: string;
  cover?: string;
  files: string[];
}

/** The post's player list, in order. */
export async function parsePost(title: string, content: string): Promise<GoldenBook> {
  const [page] = await host.select(content, 'body', {
    cover: 'img@src',
    files: ['audio source@src'],
  });
  return {
    ...splitTitle(title),
    cover: page?.cover ?? undefined,
    // WordPress adds "?_=1" to tell its players apart.
    files: (page?.files ?? []).map((f) => f.replace(/\?_=\d+$/, '')),
  };
}

export function loadPost(s: Site, post: string): Promise<GoldenBook> {
  // Golden's cache key stays as it was.
  return cached(`gold:post:${s.key ? `${s.key}:` : ''}${post}`, 24 * 3600, async () => {
    const { items } = await getPage<{ title: { rendered: string }; content: { rendered: string } }>(
      s,
      'posts',
      { include: post, _fields: 'title,content' },
    );
    const found = items[0];
    if (!found) throw new Error(`This book is no longer on ${s.name}.`);
    return parsePost(found.title.rendered, found.content.rendered);
  });
}
