import { decodeEntities, parseSize } from '../format.ts';
import { cached, getText, host } from '../host.ts';
import { hashId } from '../ids.ts';
import { hashFromMagnet, trackersOf } from '../magnet.ts';
import { relevance } from '../relevance.ts';
import type { Release } from '../types.ts';
import type { Indexer } from './types.ts';

/** TheRARBG: a general tracker. Its Books category holds audiobooks next to e-books (and a few films). */
const SITE = 'https://therarbg.to';
const NAME = 'TheRARBG';
/** The listing has no magnets: this many of the best rows get their page read for one. */
const DETAILS = 8;

const AUDIO = /\baudio ?books?\b|\bm4b\b|\bmp3\b|\baac\b|\bflac\b|unabridged|narrated|full cast/i;
const NOT_AUDIO =
  /\b(epub|mobi|pdf|azw3?|cbr|cbz|\d{3,4}p(hd)?|\d{3,4}hd|eztv|yts|[hd]vdrip|hdrip|web-?(dl|rip)|blu-?ray|x26[45]|hevc|s\d\de\d\d)\b/i;

export interface Row {
  name: string | null;
  href: string | null;
  size: string | null;
  seeders: string | null;
  added: string | null;
}

/** Rows that look like audiobooks: named so, or big without e-book or video words. */
export function audioRow(row: Row): boolean {
  const name = row.name ?? '';
  if (NOT_AUDIO.test(name)) return false;
  return AUDIO.test(name) || (parseSize(row.size ?? '') ?? 0) >= 100 * 1024 ** 2;
}

export async function parseListing(html: string): Promise<Row[]> {
  const rows = await host.select(html, 'tr.list-entry', {
    name: 'td.n a',
    href: 'td.n a@href',
    size: 'td.s',
    seeders: 'td.se',
    added: 'td.d',
  });
  return rows.filter(audioRow);
}

/** The torrent's page holds its magnet, which never changes. */
function magnetOf(path: string): Promise<string | undefined> {
  return cached(`rbg:${path}`, 30 * 24 * 3600, async () => {
    const html = await getText(`${SITE}${path}`);
    const magnet = html.match(/magnet:\?xt=urn:btih:[^"'<\s]+/)?.[0];
    return magnet ? decodeEntities(magnet) : undefined;
  });
}

async function toRelease(row: Row): Promise<Release | undefined> {
  if (!row.href?.startsWith('/post-detail/') || !row.name) return undefined;
  const magnet = await magnetOf(row.href).catch(() => undefined);
  const hash = hashFromMagnet(magnet);
  if (!hash) return undefined;
  const added = row.added ? new Date(`${row.added}T00:00:00Z`) : undefined;
  return {
    id: hashId(hash),
    infoHash: hash,
    title: row.name.trim(),
    source: NAME,
    size: parseSize(row.size ?? ''),
    seeders: Number.parseInt(row.seeders ?? '', 10) || 0,
    added: added && !Number.isNaN(added.getTime()) ? added.toISOString() : undefined,
    trackers: trackersOf(magnet),
  };
}

export const therarbg: Indexer = {
  name: NAME,
  search: async (query) => {
    // Colons and slashes would end the search part of the address.
    const q = encodeURIComponent(query.replace(/[:/]+/g, ' ').trim());
    const rows = await parseListing(
      await getText(`${SITE}/get-posts/keywords:${q}:category:Books/`),
    );
    // Its search is loose ("dune" finds "Duet"): spend the page reads on real matches first.
    const score = (r: Row) => relevance(r.name ?? '', query) * 1e6 + (Number(r.seeders) || 0);
    const best = rows.sort((a, b) => score(b) - score(a)).slice(0, DETAILS);
    const releases = await Promise.all(best.map(toRelease));
    return releases.filter((r): r is Release => r !== undefined);
  },
};
