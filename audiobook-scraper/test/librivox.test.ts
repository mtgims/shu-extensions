import assert from 'node:assert/strict';
import { test } from 'node:test';
import { identifierOf, lvId, partsOf, plainWords, seconds } from '../src/librivox/archive.ts';

test('LibriVox: lengths, ids and search words', () => {
  assert.equal(seconds('1133.07'), 1133);
  assert.equal(seconds('18:52'), 1132);
  assert.equal(seconds('1:02:03'), 3723);
  assert.equal(seconds('n/a'), undefined);
  assert.equal(identifierOf(lvId('pride_and_prejudice_librivox')), 'pride_and_prejudice_librivox');
  assert.equal(identifierOf('gold:1'), undefined);
  // Lower case, or OR and AND would be read as the archive's operators.
  assert.equal(plainWords('Dune: (Book 1) OR "x"'), 'dune   book 1  or  x');
});

test('LibriVox: 64 kbps copies in the order of their originals', () => {
  const parts = partsOf('book', [
    { name: 'b_02.mp3', format: 'VBR MP3', track: '2/2', title: 'Two' },
    { name: 'b_01.mp3', format: 'VBR MP3', track: '1/2', title: 'One' },
    {
      name: 'b_02_64kb.mp3',
      format: '64Kbps MP3',
      original: 'b_02.mp3',
      title: 'Two',
      length: '1:00',
    },
    {
      name: 'b_01_64kb.mp3',
      format: '64Kbps MP3',
      original: 'b_01.mp3',
      title: 'One',
      length: '2:00',
    },
    { name: 'cover.jpg', format: 'JPEG' },
  ]);
  assert.deepEqual(parts, [
    { title: 'One', url: 'https://archive.org/download/book/b_01_64kb.mp3', duration: 120 },
    { title: 'Two', url: 'https://archive.org/download/book/b_02_64kb.mp3', duration: 60 },
  ]);
});
