import { decodeEntities } from '../format.ts';
import { cached, getJson } from '../host.ts';
import type { Release } from '../types.ts';

/** LibriVox files every recording on the Internet Archive, whose search and file lists we use. */
const ARCHIVE = 'https://archive.org';
export const NAME = 'LibriVox';
export const PAGE = 20;

export const lvId = (identifier: string) => `lv:${identifier}`;
export const identifierOf = (id: string) => id.match(/^lv:([\w.-]+)$/)?.[1];
export const coverOf = (identifier: string) => `${ARCHIVE}/services/img/${identifier}`;

const first = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);

interface Doc {
  identifier: string;
  title?: string | string[];
  creator?: string | string[];
}

export type Order = 'downloads' | 'publicdate';

/** Search words without the archive's query syntax. */
export const plainWords = (q: string) =>
  q
    .replace(/[^\p{L}\p{N}\s']+/gu, ' ')
    .trim()
    .toLowerCase();

/** Recordings by title or author words, or all of them, page starts at 1. */
export function listBooks(page: number, order: Order, search?: string) {
  const words = search ? plainWords(search) : '';
  const q = ['collection:librivoxaudio', 'mediatype:audio'];
  // Every word in the title or the author: "pride prejudice austen" finds the book.
  for (const w of words.split(/\s+/).filter(Boolean)) q.push(`(title:${w} OR creator:${w})`);
  return cached(`lv:list:${order}:${words}:${page}`, 3600, async () => {
    const res = await getJson<{ response: { numFound: number; docs: Doc[] } }>(
      `${ARCHIVE}/advancedsearch.php`,
      {
        query: {
          q: q.join(' AND '),
          'fl[]': 'identifier,title,creator',
          'sort[]': `${order} desc`,
          rows: PAGE,
          page,
          output: 'json',
        },
      },
    );
    const releases: Release[] = res.response.docs.map((d) => ({
      id: lvId(d.identifier),
      title: decodeEntities(first(d.title) ?? d.identifier),
      author: first(d.creator),
      source: NAME,
      poster: coverOf(d.identifier),
    }));
    return { releases, hasMore: page * PAGE < res.response.numFound };
  });
}

interface File {
  name: string;
  format?: string;
  title?: string;
  track?: string;
  length?: string;
  original?: string;
}

/** "1133.07", "18:52" or "1:02:03" → whole seconds. */
export function seconds(length?: string): number | undefined {
  if (!length) return undefined;
  const parts = length.split(':').map(Number);
  if (parts.some((p) => Number.isNaN(p))) return undefined;
  return Math.round(parts.reduce((total, p) => total * 60 + p, 0));
}

/** Streaming copies first: LibriVox's 64 kbps files are a third of the originals' size. */
const FORMATS = ['64Kbps MP3', '128Kbps MP3', 'VBR MP3'];

export interface Part {
  title: string;
  url: string;
  duration?: number;
}

/** One file per section, in reading order; derived copies take the track of their original. */
export function partsOf(identifier: string, files: File[]): Part[] {
  const format = FORMATS.find((f) => files.some((file) => file.format === f));
  const chosen = files.filter((f) =>
    format ? f.format === format : f.name.toLowerCase().endsWith('.mp3'),
  );
  const tracks = new Map(files.map((f) => [f.name, Number.parseInt(f.track ?? '', 10)]));
  const track = (f: File) => {
    const own = tracks.get(f.name);
    const t = own && !Number.isNaN(own) ? own : tracks.get(f.original ?? '');
    return t && !Number.isNaN(t) ? t : Number.MAX_SAFE_INTEGER;
  };
  return chosen
    .sort((a, b) => track(a) - track(b) || a.name.localeCompare(b.name, 'en', { numeric: true }))
    .map((f, i) => ({
      title: f.title?.trim() || `Part ${i + 1}`,
      url: `${ARCHIVE}/download/${identifier}/${f.name.split('/').map(encodeURIComponent).join('/')}`,
      duration: seconds(f.length),
    }));
}

export interface LibriVoxBook {
  title: string;
  author?: string;
  description?: string;
  year?: string;
  parts: Part[];
}

const plainText = (html?: string) =>
  html
    ? decodeEntities(html.replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '')).trim()
    : undefined;

export function loadBook(identifier: string): Promise<LibriVoxBook> {
  return cached(`lv:item:${identifier}`, 7 * 24 * 3600, async () => {
    const item = await getJson<{
      metadata?: {
        title?: string;
        creator?: string | string[];
        description?: string | string[];
        date?: string;
      };
      files?: File[];
    }>(`${ARCHIVE}/metadata/${identifier}`);
    const m = item.metadata;
    if (!m) throw new Error('This recording is no longer on LibriVox.');
    return {
      title: decodeEntities(m.title ?? identifier),
      author: first(m.creator),
      description: plainText(first(m.description)),
      year: m.date?.slice(0, 4),
      parts: partsOf(identifier, item.files ?? []),
    };
  });
}
