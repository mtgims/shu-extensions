import { toSummary } from './books.ts';
import { coverOf, identifierOf, listBooks, loadBook, NAME, PAGE } from './librivox/archive.ts';
import { mainTitle, rankReleases, type WorkQuery } from './releases.ts';
import { VERSION } from './version.ts';

/** Public-domain audiobooks read by LibriVox volunteers, streamed from the Internet Archive. */

async function bookOf(bookId: string) {
  const identifier = identifierOf(bookId);
  if (!identifier) throw new Error(`Unknown book: ${bookId}`);
  return loadBook(identifier);
}

const pageOf = (skip?: number) => Math.floor((skip ?? 0) / PAGE) + 1;

const extension = {
  manifest: {
    id: 'community.librivox',
    name: NAME,
    version: VERSION,
    updateUrl:
      'https://raw.githubusercontent.com/mtgims/shu-extensions/main/audiobook-scraper/dist/librivox.js',
    description:
      'Free public-domain audiobooks read by LibriVox volunteers: classics in many languages, streamed from the Internet Archive. No account.',
    releases: true,
    catalogs: [
      { id: 'search', name: NAME, search: true },
      { id: 'popular', name: `Popular on ${NAME}` },
      { id: 'latest', name: `New on ${NAME}` },
    ],
  },

  async catalog(catalogId: string, query: { search?: string | null; skip?: number }) {
    const search = query.search?.trim();
    if (catalogId === 'search' && !search) return { books: [], hasMore: false };
    const order = catalogId === 'latest' ? 'publicdate' : 'downloads';
    const { releases, hasMore } = await listBooks(pageOf(query.skip), order, search || undefined);
    return { books: releases.map(toSummary), hasMore };
  },

  async releases(work: WorkQuery) {
    const words = [mainTitle(work.title), work.authors?.[0]?.split(' ').pop()].join(' ');
    const { releases } = await listBooks(1, 'downloads', words);
    const byId = new Map(releases.map((r) => [r.id, r]));
    // Ranked on "Author – Title" as torrent names read, so another author's book stands out.
    const named = releases.map((r) => ({
      ...r,
      title: `${r.author ?? ''} – ${r.title}`,
      author: undefined,
    }));
    const books = rankReleases(named, work).map(({ release, notes, match }) => ({
      ...toSummary(byId.get(release.id) ?? release),
      tags: notes,
      match,
    }));
    return { books, hasMore: false };
  },

  async book(bookId: string) {
    const book = await bookOf(bookId);
    if (book.parts.length === 0) throw new Error('This recording has no audio files.');
    const total = book.parts.reduce((sum, p) => sum + (p.duration ?? 0), 0);
    return {
      id: bookId,
      title: book.title,
      authors: book.author ? [book.author] : undefined,
      cover: coverOf(identifierOf(bookId) ?? ''),
      details: NAME,
      description: book.description,
      year: book.year,
      durationMinutes: total > 0 ? Math.round(total / 60) : undefined,
      chapters: book.parts.map((p, i) => ({ id: String(i), title: p.title, duration: p.duration })),
    };
  },

  async sources(bookId: string, chapterId: string) {
    const part = (await bookOf(bookId)).parts[Number(chapterId)];
    if (!part) return { sources: [], message: 'This part is missing on LibriVox.' };
    return { sources: [{ id: 'mp3', name: NAME, url: part.url }] };
  },
};

(globalThis as unknown as { extension: typeof extension }).extension = extension;
