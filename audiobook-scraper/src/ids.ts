/**
 * Book ids. They carry what is needed to load the book again after the app restarts:
 *   atb:h:<infohash>            a torrent known by hash (Knaben, Bitsearch, TheRARBG, RuTor, Torznab)
 *   atb:tpb:<tpb id>:<infohash>  a Pirate Bay torrent (its id gives the file list)
 *   atb:abb:<slug>               an AudioBook Bay post (the hash is on the post)
 * Chapter ids start with the file index in the torrent, or -1 for "the whole torrent". Since
 * 1.8.1 they also carry the hash and the file's details (chapterId), so a chapter still plays
 * when the book's page can't be read.
 */
import type { FileTarget } from './files.ts';

const PREFIX = 'atb:';

export const hashId = (hash: string) => `${PREFIX}h:${hash.toLowerCase()}`;
export const tpbId = (id: string, hash: string) => `${PREFIX}tpb:${id}:${hash.toLowerCase()}`;
export const abbId = (slug: string) => `${PREFIX}abb:${slug}`;

export type ParsedId =
  | { kind: 'h'; hash: string }
  | { kind: 'tpb'; tpbId: string; hash: string }
  | { kind: 'abb'; slug: string };

export function parseId(id: string): ParsedId | undefined {
  let m = id.match(/^atb:h:([0-9a-f]{40})$/);
  if (m?.[1]) return { kind: 'h', hash: m[1] };
  m = id.match(/^atb:tpb:(\d+):([0-9a-f]{40})$/);
  if (m?.[1] && m[2]) return { kind: 'tpb', tpbId: m[1], hash: m[2] };
  m = id.match(/^atb:abb:([^:/?#\s]+)$/);
  if (m?.[1]) return { kind: 'abb', slug: m[1] };
  return undefined;
}

/** `<index>:<hash>:<position>:<count>:<size>:<name>`; the name goes last as it may hold `:`. */
export const chapterId = (idx: number, hash: string | undefined, t: FileTarget = {}) =>
  hash
    ? [idx, hash, t.position ?? '', t.count ?? '', t.size ?? '', t.name ?? ''].join(':')
    : String(idx);

/** Reads chapter ids of both kinds; `idx` is the file index as text. */
export function parseChapterId(id: string): { idx: string; hash?: string; target?: FileTarget } {
  const m = id.match(/^(-?\d+):([0-9a-f]{40}):(\d*):(\d*):(\d*):([\s\S]*)$/);
  if (!m?.[1] || !m[2]) return { idx: id };
  const num = (s?: string) => (s ? Number(s) : undefined);
  return {
    idx: m[1],
    hash: m[2],
    target: { position: num(m[3]), count: num(m[4]), size: num(m[5]), name: m[6] || undefined },
  };
}
