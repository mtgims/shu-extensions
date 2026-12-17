// Pure logic of the extension, run in Node. Parsing with host.select and real requests are
// covered by the app's integration test, which runs this extension in the real engine.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toBook, toSummary } from '../src/books.ts';
import { flattenTree } from '../src/debrid/alldebrid.ts';
import { chapters, naturalCompare, pickFile } from '../src/files.ts';
import { audioTags, formatSize, parseSize } from '../src/format.ts';
import { abbId, chapterId, hashId, parseChapterId, parseId, tpbId } from '../src/ids.ts';
import { toRelease as fromKnaben } from '../src/indexers/knaben.ts';
import { toRelease as fromTpb } from '../src/indexers/piratebay.ts';
import { toRelease as fromRutor } from '../src/indexers/rutor.ts';
import { parseFeed } from '../src/indexers/torznab.ts';
import { hashFromMagnet, magnetLink, normalizeHash, trackersOf } from '../src/magnet.ts';
import { languageOf, mainTitle, rankReleases } from '../src/releases.ts';
import { relevance } from '../src/relevance.ts';
import { mergeDuplicates, rank } from '../src/search.ts';
import type { Release } from '../src/types.ts';

const HASH = '0f54898dc1b8e49d96e32827377f651ea6c935af';

test('natural order without Intl', () => {
  const names = [
    'Chapter 10.mp3',
    'chapter 2.mp3',
    'Chapter 1.mp3',
    'Intro.mp3',
    'Chapter 02b.mp3',
  ];
  assert.deepEqual(names.sort(naturalCompare), [
    'Chapter 1.mp3',
    'chapter 2.mp3',
    'Chapter 02b.mp3',
    'Chapter 10.mp3',
    'Intro.mp3',
  ]);
  assert.deepEqual(
    chapters([{ name: 'b/10.mp3' }, { name: 'b/cover.jpg' }, { name: 'b/9.MP3' }]).map(
      (f) => f.name,
    ),
    ['b/9.MP3', 'b/10.mp3'],
  );
});

test('book ids carry what is needed after a restart', () => {
  assert.deepEqual(parseId(tpbId('45465717', HASH.toUpperCase())), {
    kind: 'tpb',
    tpbId: '45465717',
    hash: HASH,
  });
  assert.deepEqual(parseId(hashId(HASH)), { kind: 'h', hash: HASH });
  assert.deepEqual(parseId(abbId('some-book')), { kind: 'abb', slug: 'some-book' });
  assert.equal(parseId('atb:abb:../x'), undefined);
  assert.equal(parseId('atb:h:nothex'), undefined);
});

// AudioBook Bay lists "Folder File.ext" for "Folder/File.ext" and uses curly apostrophes.
const hpOnTorbox = [
  ["01 Harry Potter and the Philosopher's Stone (FCE)", "Philosopher's Stone", 644_811_325],
  ['04 Harry Potter and the Goblet of Fire (FCE)', 'Goblet of Fire', 1_401_000_000],
  ['07 Harry Potter and the Deathly Hallows (FCE)', 'Deathly Hallows', 1_389_000_000],
].map(([folder, title, size]) => ({
  name: `Complete Harry Potter (Fullcast)/${folder}/Harry Potter and the ${title} [Opus 5.1ch Encode].opus`,
  size: size as number,
}));

test('pickFile: name, joined path, size, then position', () => {
  const listed = (n: string, t: string) =>
    `${n} Harry Potter and the ${t} (FCE) Harry Potter and the ${t} [Opus 5.1ch Encode].opus`;
  assert.equal(pickFile(hpOnTorbox, { name: listed('01', 'Philosopher’s Stone') }), hpOnTorbox[0]);
  assert.equal(pickFile(hpOnTorbox, { name: listed('07', 'Deathly Hallows') }), hpOnTorbox[2]);

  const renamed = hpOnTorbox.map((f, i) => ({ ...f, name: `disc ${i}/track.opus` }));
  assert.equal(pickFile(renamed, { name: 'x', size: Math.round(614.94 * 1024 ** 2) }), renamed[0]);
  const gb13 = Math.round(1.3 * 1024 ** 3);
  assert.equal(pickFile(renamed, { name: 'x', size: gb13 }), undefined);
  assert.equal(pickFile(renamed, { name: 'x', size: gb13, position: 2, count: 3 }), renamed[2]);
  assert.equal(pickFile(renamed, { name: 'x', position: 2, count: 7 }), undefined);
  assert.equal(pickFile(renamed)?.size, 1_401_000_000);

  const cyrillic = [{ name: 'Книга/Глава 1.mp3' }, { name: 'Книга/Глава 2.mp3' }];
  assert.equal(pickFile(cyrillic, { name: 'Глава 2.mp3' }), cyrillic[1]);
  assert.equal(pickFile(cyrillic, { name: 'Глава 3.mp3' }), undefined);
});

test('magnets and hashes without URLSearchParams', () => {
  const magnet = magnetLink(HASH, 'A Book & More', ['udp://a.example:1/announce']);
  assert.match(
    magnet,
    new RegExp(`^magnet:\\?xt=urn:btih:${HASH}&dn=A%20Book%20%26%20More&tr=udp`),
  );
  assert.deepEqual(trackersOf(magnet).slice(0, 1), ['udp://a.example:1/announce']);
  assert.equal(hashFromMagnet(magnet), HASH);
  assert.equal(normalizeHash('B5KITDOBXDSJ3FXDFATTO73FD2TMSNNP'), HASH);
});

test('indexer rows become releases with mergeable ids', () => {
  const tpb = fromTpb({
    id: '45465717',
    name: 'Book',
    info_hash: HASH.toUpperCase(),
    seeders: '338',
    size: '933905211',
    added: '1621161202',
    category: '102',
  });
  const knHit = {
    title: 'Book',
    hash: HASH,
    bytes: 1,
    seeders: 5,
    date: null,
    cachedOrigin: 'The Pirate Bay (proxy)',
    details: 'https://knaben.xyz/thepiratebay/description.php?id=45465717',
    magnetUrl: `magnet:?xt=urn:btih:${HASH}&tr=udp%3A%2F%2Ft.example%3A1%2Fannounce`,
  };
  const kn = fromKnaben(knHit);
  assert.equal(tpb?.id, kn?.id);
  // Knaben's other mirror of the same site.
  const v2 = fromKnaben({ ...knHit, cachedOrigin: 'The Pirate Bay (proxy v2)' });
  assert.equal(v2?.id, tpb?.id);
  assert.equal(v2?.source, 'The Pirate Bay');
  const [merged] = mergeDuplicates([tpb as Release, kn as Release]);
  assert.equal(merged?.seeders, 338);
  assert.ok(merged?.trackers?.includes('udp://t.example:1/announce'));
});

test('RuTor rows: audiobooks only, size and peers counted from the end', () => {
  const magnet = `magnet:?xt=urn:btih:${HASH}&tr=udp://opentor.net:6969&tr=http://retracker.local/announce`;
  const row = {
    cells: ['22 Сен 26', 'Стивен Кинг - Томминокеры (2025) МР3 ', '8', '1.2 GB', ' 16  0'],
    links: ['//d.rutor.info/download/1', magnet, '/torrent/1/x'],
    seeders: ' 16',
  };
  const r = fromRutor(row);
  assert.equal(r?.id, hashId(HASH));
  assert.equal(r?.seeders, 16);
  assert.equal(r?.size, Math.round(1.2 * 1024 ** 3));
  assert.equal(r?.added, '2026-09-22T00:00:00.000Z');
  assert.deepEqual(r?.trackers, ['udp://opentor.net:6969']);
  assert.equal(
    fromRutor({ ...row, cells: ['', 'Роберт Сойер - Сборник (2010) FB2', '1 GB', '1'] }),
    undefined,
  );
});

test('ranking: title match, then unknown seeders, then most seeders', () => {
  assert.equal(relevance('Project Hail Mary Andy Weir', 'andy weir project hail mary'), 1);
  const list: Release[] = [
    { id: '1', title: 'Get Lost', source: 's', seeders: 500 },
    { id: '2', title: 'Project Hail Mary', source: 's' },
    { id: '3', title: 'Project Hail Mary MP3', source: 's', seeders: 10 },
  ];
  assert.deepEqual(
    rank(list, 'project hail mary').map((r) => r.id),
    ['2', '3', '1'],
  );
});

test('Torznab feeds parse without an XML library', () => {
  const xml = `<rss xmlns:torznab="http://torznab.com/schemas/2015/feed"><channel>
    <item><title><![CDATA[With & hash]]></title><size>1000</size><pubDate>Sun, 16 May 2021 10:00:00 +0000</pubDate>
      <torznab:attr name="seeders" value="12"/><torznab:attr name="infohash" value="${HASH}"/></item>
    <item><title>Magnet only</title><torznab:attr name="magneturl" value="magnet:?xt=urn:btih:${'a'.repeat(40)}&amp;dn=x"/></item>
    <item><title>Only a file</title><link>https://jackett/dl/1.torrent</link></item>
  </channel></rss>`;
  assert.deepEqual(
    parseFeed(xml, 'J').map((r) => [r.title, r.seeders, r.infoHash, r.size]),
    [
      ['With & hash', 12, HASH, 1000],
      ['Magnet only', undefined, 'a'.repeat(40), undefined],
    ],
  );
});

test('books: chapters in order, whole-torrent fallback, credits split', () => {
  const release: Release = {
    id: hashId(HASH),
    infoHash: HASH,
    title: 'Dune 64kbps M4B',
    source: 'AudioBook Bay',
    narrator: 'Scott Brick, Simon Vance',
    size: 1536 * 1024 ** 2,
    files: [
      { idx: 0, name: 'b/02.mp3', size: 1 },
      { idx: 1, name: 'b/cover.jpg' },
      { idx: 2, name: 'b/01.mp3', size: 1 },
    ],
  };
  const ids = toBook(release).chapters.map((c) => c.id);
  assert.deepEqual(ids, [`2:${HASH}:0:2:1:b/01.mp3`, `0:${HASH}:1:2:1:b/02.mp3`]);
  // The id alone is enough to play the chapter when the book's page is down.
  assert.deepEqual(parseChapterId(ids[1] as string), {
    idx: '0',
    hash: HASH,
    target: { position: 1, count: 2, size: 1, name: 'b/02.mp3' },
  });
  assert.deepEqual(parseChapterId('7'), { idx: '7' });
  assert.deepEqual(parseChapterId(chapterId(3, HASH, { name: 'a:b.mp3' })).target?.name, 'a:b.mp3');
  assert.deepEqual(
    toBook({ ...release, files: undefined }).chapters.map((c) => c.id),
    [`-1:${HASH}::::`],
  );
  assert.deepEqual(
    toBook({ ...release, infoHash: undefined, files: undefined }).chapters.map((c) => c.id),
    ['-1'],
  );
  const summary = toSummary(release);
  assert.deepEqual(summary.narrators, ['Scott Brick', 'Simon Vance']);
  assert.deepEqual(summary.tags, ['M4B', '64 kbps']);
  assert.equal(summary.details, '1.50 GB · AudioBook Bay');
});

test('sizes and AllDebrid trees', () => {
  assert.equal(parseSize('205.01 MBs'), Math.round(205.01 * 1024 ** 2));
  assert.equal(formatSize(undefined), '?');
  assert.deepEqual(audioTags('x 128kbps MP3'), { format: 'MP3', bitrate: '128 kbps' });
  assert.deepEqual(flattenTree([{ n: 'A', e: [{ n: '1.mp3', s: 5, l: 'u' }] }]), [
    { name: 'A/1.mp3', size: 5, link: 'u' },
  ]);
});

test('releases: the book itself first, then collections, translations and summaries', () => {
  const work = { title: "Harry Potter and the Philosopher's Stone", authors: ['J. K. Rowling'] };
  const r = (id: string, title: string, seeders?: number): Release => ({
    id,
    title,
    source: 's',
    seeders,
  });
  const ranked = rankReleases(
    [
      r(
        'ru',
        'Роулинг Джоан - Гарри Поттер и Философский камень / Harry Potter and the Philosopher’s Stone Rowling',
        90,
      ),
      r(
        'en-ru',
        '[Английский] Rowling Joanne - Harry Potter and the Philosopher’s Stone [Stephen Fry]',
        20,
      ),
      r(
        'box',
        'J.K. Rowling - Harry Potter Complete Collection (Philosopher’s Stone to Deathly Hallows)',
        500,
      ),
      r('one', 'J.K. Rowling - Harry Potter and the Philosopher’s Stone (Stephen Fry)', 40),
      r('summary', 'Summary of Harry Potter and the Philosopher’s Stone by J.K. Rowling', 5),
      r('other', 'J.K. Rowling - Harry Potter and the Chamber of Secrets', 300),
      r('wrong-author', 'Harry Potter and the Philosopher’s Stone - Fan Reading', 300),
    ],
    work,
  );
  assert.deepEqual(
    ranked.map((x) => x.release.id),
    ['one', 'en-ru', 'box', 'ru', 'summary'],
  );
  assert.equal(mainTitle('Dune: Deluxe Edition (Dune Chronicles, Book 1)'), 'Dune');
});

test('releases: translated editions rank below the original', () => {
  const work = { title: 'Atomic Habits', authors: ['James Clear'] };
  const ranked = rankReleases(
    [
      {
        id: 'hindi',
        title: 'Atomic Habits (Hindi Edition) - James Clear',
        source: 's',
        seeders: 90,
      },
      {
        id: 'es',
        title: 'James Clear - Hábitos Atómicos [Español] Atomic Habits',
        source: 's',
        seeders: 80,
      },
      { id: 'en', title: 'Atomic Habits - James Clear (Unabridged)', source: 's', seeders: 10 },
    ],
    work,
  );
  assert.deepEqual(
    ranked.map((r) => r.release.id),
    ['en', 'hindi', 'es'],
  );

  // A Spanish listener: the Spanish edition is fine, the Hindi one isn't, and an unmarked
  // release could be either, so it isn't held against.
  const forSpanish = rankReleases(
    [
      { id: 'hindi', title: 'Atomic Habits (Hindi Edition) - James Clear', source: 's' },
      { id: 'es', title: 'Atomic Habits [Español] - James Clear', source: 's' },
      { id: 'plain', title: 'Atomic Habits - James Clear', source: 's' },
      { id: 'eng', title: 'Atomic Habits - James Clear [English]', source: 's' },
    ],
    work,
    'es',
  );
  const match = Object.fromEntries(forSpanish.map((r) => [r.release.id, r.match]));
  assert.deepEqual(match, { es: 'good', plain: 'good', hindi: 'poor', eng: 'poor' });
  assert.ok(
    rankReleases(
      [{ id: 'x', title: 'Atomic Habits (Hindi Edition) - James Clear', source: 's' }],
      work,
      'any',
    )[0]?.match !== 'poor',
  );
});

test('RuTracker: the Russian copy of title and author is no extra word', () => {
  const [english] = rankReleases(
    [
      {
        id: 'ru',
        title:
          'Фрэнк Херберт. Дюна (Английский) / Frank Herbert - Dune [read by Scott Brick, 2007]',
        source: 'RuTracker.org',
      },
    ],
    { title: 'Dune', authors: ['Frank Herbert'], narrators: ['Scott Brick'] },
  );
  assert.equal(english?.match, 'good');
});

test('the language a release names', () => {
  assert.equal(languageOf('Dune [Español]'), 'es');
  assert.equal(languageOf('Dune (Français)'), 'fr');
  assert.equal(languageOf('[Английский] Герберт - Dune'), 'en');
  assert.equal(languageOf('Герберт Фрэнк - Дюна'), 'ru');
  assert.equal(languageOf('Dune - Frank Herbert (Unabridged)'), undefined);
});

test('releases: words the book does not explain push sequels down', () => {
  const work = { title: 'Dune', authors: ['Frank Herbert'] };
  const r = (id: string, title: string, seeders: number): Release => ({
    id,
    title,
    source: 's',
    seeders,
  });
  const ranked = rankReleases(
    [
      r('messiah', 'Frank Herbert - Dune Messiah [Unabridged]', 400),
      r('children', 'Frank Herbert - Children of Dune (2008) MP3 64kbps', 300),
      r('dune', 'Frank Herbert - Dune [Unabridged] [M4B 128k]', 50),
    ],
    work,
  );
  assert.deepEqual(
    ranked.map((x) => x.release.id),
    ['dune', 'messiah', 'children'],
  );
});

test('releases: the catalog narrator and a fitting size win, with notes saying so', () => {
  const work = {
    title: "Harry Potter and the Philosopher's Stone",
    authors: ['J. K. Rowling'],
    narrators: ['Stephen Fry'],
    durationMinutes: 9 * 60 + 30,
  };
  const mb = 1024 * 1024;
  const r = (id: string, title: string, size: number, narrator?: string): Release => ({
    id,
    title,
    source: 's',
    seeders: 10,
    size,
    narrator,
  });
  const ranked = rankReleases(
    [
      r('dale', "Rowling - Harry Potter and the Philosopher's Stone", 300 * mb, 'Jim Dale'),
      r('sample', "J.K. Rowling - Harry Potter and the Philosopher's Stone (Stephen Fry)", 20 * mb),
      r('fry', "J.K. Rowling - Harry Potter and the Philosopher's Stone (Stephen Fry)", 280 * mb),
      r('huge', "J.K. Rowling - Harry Potter and the Philosopher's Stone", 9000 * mb),
    ],
    work,
  );
  assert.deepEqual(
    ranked.map((x) => x.release.id),
    ['fry', 'dale', 'sample', 'huge'],
  );
  const notes = Object.fromEntries(ranked.map((x) => [x.release.id, x.notes]));
  assert.deepEqual(notes.fry, ['Same narrator', 'Length matches']);
  assert.deepEqual(notes.dale, ['Different narrator', 'Length matches']);
  assert.deepEqual(notes.sample, ['Same narrator', 'Too small for the whole book']);
  assert.deepEqual(notes.huge, ['Possibly several books']);
});

test('releases: another author with the same surname, radio dramas and volume sets rank low', () => {
  const dune = { title: 'Dune', authors: ['Frank Herbert'], narrators: ['Scott Brick'] };
  const r = (id: string, title: string): Release => ({ id, title, source: 's', seeders: 10 });
  const ranked = rankReleases(
    [
      r('winds', 'THE WINDS OF DUNE - Brian Herbert. Scott Brick.'),
      r('volumes', 'Dune Volumes 1 - 6 - Frank Herbert'),
      r('dune', 'Frank Herbert - Dune'),
    ],
    dune,
  );
  assert.deepEqual(
    ranked.map((x) => x.release.id),
    ['dune', 'volumes', 'winds'],
  );
  assert.ok(ranked[2]?.notes.includes('Different author'));
  assert.ok(ranked[1]?.notes.includes('Possibly a collection'));

  const hobbit = { title: 'The Hobbit', authors: ['J.R.R. Tolkien'] };
  const hobbits = rankReleases(
    [
      r('drama', 'J.R.R. Tolkien - The Hobbit - NPR Radio Drama [flac]'),
      r('reading', 'JRR Tolkien - The Hobbit (Unabridged)'),
      r('abridged', 'THE HOBBIT - JRR Tolkien. Read Nicol Williamson-Abr'),
    ],
    hobbit,
  );
  assert.deepEqual(
    hobbits.map((x) => x.release.id),
    ['reading', 'abridged', 'drama'],
  );
  assert.deepEqual(hobbits[0]?.notes, []);
  assert.deepEqual(hobbits[1]?.notes, ['Abridged']);

  // Initials in the catalog, the first name in the torrent: the same author.
  const stone = rankReleases(
    [r('joanne', "Harry Potter and the Philosopher's Stone - Joanne Rowling")],
    { title: "Harry Potter and the Philosopher's Stone", authors: ['J. K. Rowling'] },
  );
  assert.deepEqual(stone[0]?.notes, []);
});

test('releases: only a clean match is good enough to play without asking', () => {
  const dune = { title: 'Dune', authors: ['Frank Herbert'], narrators: ['Scott Brick'] };
  const r = (id: string, title: string, size?: number): Release => ({
    id,
    title,
    source: 's',
    seeders: 10,
    size,
  });
  const match = (title: string, work: Parameters<typeof rankReleases>[1] = dune) =>
    rankReleases([r('x', title)], work)[0]?.match;
  assert.equal(match('Frank Herbert - Dune [Unabridged] [M4B 128k]'), 'good');
  assert.equal(match('Frank Herbert - Dune (read by Scott Brick)'), 'good');
  assert.equal(match('Frank Herbert - Dune Messiah'), 'fair');
  assert.equal(match('Dune Volumes 1 - 6 - Frank Herbert'), 'poor');
  assert.equal(match('THE WINDS OF DUNE - Brian Herbert. Scott Brick.'), 'poor');
  assert.equal(match('Summary of Dune by Frank Herbert'), 'poor');
  const frankenstein = { title: 'Frankenstein', authors: ['Mary Shelley'] };
  // Not someone else; the middle name still counts as an unexplained word.
  assert.equal(match('Mary Wollstonecraft Shelley - Frankenstein', frankenstein), 'fair');
  assert.equal(match('Percy Bysshe Shelley - Frankenstein', frankenstein), 'poor');
  const timed = { ...dune, durationMinutes: 21 * 60 };
  assert.equal(
    rankReleases([r('sample', 'Frank Herbert - Dune', 30 * 1024 * 1024)], timed)[0]?.match,
    'poor',
  );
});
