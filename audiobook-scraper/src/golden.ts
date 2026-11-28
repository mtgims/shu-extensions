import { toSummary } from './books.ts';
import { listAll, loadPost, PAGE, postOf, SITES, withoutCopies } from './golden/site.ts';
import { mainTitle, rankReleases, type WorkQuery } from './releases.ts';
import type { Release } from './types.ts';
import { VERSION } from './version.ts';

/** Audiobooks streamed as plain MP3 files from a few WordPress sites: no torrents, no account. */
const NAME = 'MP3 Audiobooks';

async function bookOf(bookId: string) {
  const found = postOf(bookId);
  if (!found) throw new Error(`Unknown book: ${bookId}`);
  return { site: found.site, book: await loadPost(found.site, found.post) };
}

/** Each site's own order kept, taking turns. */
function interleave(lists: Release[][]): Release[] {
  const out: Release[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) {
    for (const l of lists) {
      const r = l[i];
      if (r) out.push(r);
    }
  }
  return out;
}

const extension = {
  manifest: {
    id: 'community.golden-audiobooks',
    name: NAME,
    version: VERSION,
    updateUrl:
      'https://raw.githubusercontent.com/mtgims/shu-extensions/main/audiobook-scraper/dist/golden-audiobooks.js',
    description: `Plays audiobooks from ${SITES.map((s) => s.name).join(', ')}, which stream them as MP3 files: no torrents and no account. Mostly popular English books.`,
    releases: true,
    catalogs: [
      { id: 'search', name: NAME, search: true },
      { id: 'latest', name: `New on ${NAME}` },
    ],
  },

  async catalog(catalogId: string, query: { search?: string | null; skip?: number }) {
    const search = query.search?.trim();
    if (catalogId === 'search') {
      // One page from each site; how many each sends varies, so later pages can't be counted.
      if (!search || (query.skip ?? 0) > 0) return { books: [], hasMore: false };
      const { perSite } = await listAll(1, search);
      return { books: withoutCopies(interleave(perSite)).map(toSummary), hasMore: false };
    }
    // shortcut: assumes every site fills its page (true for the thousands of newest posts);
    // a site that fails for one page shifts the next page by a few books.
    const page = Math.floor((query.skip ?? 0) / (PAGE * SITES.length)) + 1;
    const { perSite, hasMore } = await listAll(page);
    const books = perSite.flat().sort((a, b) => (b.added ?? '').localeCompare(a.added ?? ''));
    return { books: books.map(toSummary), hasMore };
  },

  async releases(work: WorkQuery) {
    // WordPress matches "Half-Blood" only as one word; the sites write "Half Blood".
    const { perSite } = await listAll(1, mainTitle(work.title).replace(/-/g, ' '));
    const releases = withoutCopies(perSite.flat());
    const byId = new Map(releases.map((r) => [r.id, r]));
    // Ranked on "Author – Title" as torrent names read, so another author's book stands out.
    // Some posts name no author: assumed to be the catalog's, never better than fair.
    const named = releases.map((r) => ({
      ...r,
      title: `${r.author ?? work.authors?.[0] ?? ''} – ${r.title}`,
      author: undefined,
    }));
    const books = rankReleases(named, work).map(({ release, notes, match }) => {
      const original = byId.get(release.id) ?? release;
      const guessed = !original.author;
      return {
        ...toSummary(original),
        tags: guessed ? ['Author not named', ...notes] : notes,
        match: guessed && match === 'good' ? 'fair' : match,
      };
    });
    return { books, hasMore: false };
  },

  async book(bookId: string) {
    const { site, book } = await bookOf(bookId);
    if (book.files.length === 0) throw new Error(`This book has no audio on ${site.name}.`);
    return {
      id: bookId,
      title: book.title,
      authors: book.author ? [book.author] : undefined,
      narrators: book.narrator ? [book.narrator] : undefined,
      cover: book.cover,
      details: site.name,
      chapters: book.files.map((_, i) => ({ id: String(i), title: `Part ${i + 1}` })),
    };
  },

  async sources(bookId: string, chapterId: string) {
    const { site, book } = await bookOf(bookId);
    const url = book.files[Number(chapterId)];
    if (!url) return { sources: [], message: `This part is missing on ${site.name}.` };
    return { sources: [{ id: 'mp3', name: site.name, url }] };
  },
};

(globalThis as unknown as { extension: typeof extension }).extension = extension;
