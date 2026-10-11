import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { pictureType, pictureUrl } from '../picture';

test('picture - an image in the repo passes, with its type', () => {
  assert.equal(pictureType('docs/screenshots/map.png', 'main'), 'image/png');
  assert.equal(pictureType('a/b.JPG', 'feature/x'), 'image/jpeg');
  assert.equal(pictureType('a.webp', ''), 'image/webp');
});

test('picture - no path out of the repo, no script, no bad branch name', () => {
  for (const path of ['', '/etc/passwd.png', '../x.png', 'a/../../x.png', 'a//b.png', './a.png', 'a\\b.png', 'a\u0000.png']) assert.equal(pictureType(path, 'main'), null, path);
  for (const path of ['logo.svg', 'page.html', 'x.js', 'noext']) assert.equal(pictureType(path, 'main'), null, path);
  assert.equal(pictureType('a.png', '../main'), null);
  assert.equal(pictureType('a.png', 'a..b'), null);
});

test('picture - the address names the branch and the path, encoded', () => {
  assert.equal(pictureUrl('o', 'r', 'feat/a b', 'docs/x y.png'), '/r/o/r/picture?ref=feat%2Fa+b&path=docs%2Fx+y.png');
  assert.equal(pictureUrl('o', 'r', undefined, 'x.png'), '/r/o/r/picture?path=x.png');
});
