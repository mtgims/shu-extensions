import assert from 'node:assert/strict';
import { test } from 'node:test';
import { audioRow, type Row } from '../src/indexers/therarbg.ts';

const row = (name: string, size = '50 MB'): Row => ({
  name,
  href: '/post-detail/1/x/',
  size,
  seeders: '3',
  added: '2026-11-24',
});

test('TheRARBG: audiobooks kept, e-books and films in Books left out', () => {
  assert.ok(audioRow(row('Erica Ridley Dawn with a Duke Audiobook M4B MrJones')));
  // No audio word, but too big for an e-book.
  assert.ok(audioRow(row('Dune - Frank Herbert', '1.3 GB')));
  assert.ok(!audioRow(row('Dune - Frank Herbert')));
  assert.ok(!audioRow(row('All Dune books + short stories + extras ePUB', '200 MB')));
  assert.ok(!audioRow(row('Dune Part Three (2026) [1080p] [WEBRip] [YTS.MX]', '2 GB')));
  assert.ok(!audioRow(row('Dune Parte Tres 720HD (2026)', '2 GB')));
  assert.ok(!audioRow(row('Project Hail Mary (2026) 2160pHD EZtv ENGSubs', '9 GB')));
});
