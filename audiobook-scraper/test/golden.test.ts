import assert from 'node:assert/strict';
import { test } from 'node:test';
import { goldId, postOf, SITES, splitTitle, withoutCopies } from '../src/golden/site.ts';

test('MP3 sites: author and title from a post title', () => {
  assert.deepEqual(splitTitle('Andy Weir &#8211; Project Hail Mary Audiobook'), {
    author: 'Andy Weir',
    title: 'Project Hail Mary',
  });
  assert.deepEqual(splitTitle('Ernest Cline &#8211; Ready Player One Audiobook Free Online'), {
    author: 'Ernest Cline',
    title: 'Ready Player One',
  });
  // No author, the site's own typo and a narrator.
  assert.deepEqual(splitTitle('Harry Potter and the Half Blood Prince Audibook (Stephen Fry)'), {
    title: 'Harry Potter and the Half Blood Prince',
    narrator: 'Stephen Fry',
  });
  // Hot Audiobooks puts the author last.
  assert.deepEqual(splitTitle('God Emperor of Dune Audiobook by Frank Herbert'), {
    title: 'God Emperor of Dune',
    author: 'Frank Herbert',
  });
});

test('MP3 sites: book ids, old Golden ones included', () => {
  const [golden, , hot] = SITES;
  assert.equal(goldId(golden, 30532), 'gold:30532');
  assert.deepEqual(postOf('gold:30532'), { site: golden, post: '30532' });
  assert.deepEqual(postOf(goldId(hot, 2137)), { site: hot, post: '2137' });
  assert.equal(postOf('gold:nope:1'), undefined);
  assert.equal(postOf('atb:h:abc'), undefined);
});

test('MP3 sites: the same book on two sites is kept once', () => {
  const books = withoutCopies([
    { id: 'gold:1', title: 'Children of Dune', author: 'Frank Herbert', source: 'a' },
    { id: 'gold:full:2', title: 'Children of Dune', author: 'Frank  Herbert', source: 'b' },
    { id: 'gold:hot:3', title: 'Dune Messiah', author: 'Frank Herbert', source: 'c' },
  ]);
  assert.deepEqual(
    books.map((b) => b.id),
    ['gold:1', 'gold:hot:3'],
  );
});
