import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
test('keepsake asset stays within the accepted local-only SVG subset', () => {
  const svg = read('assets/images/wooden-keepsake.svg');
  assert.match(svg, /width="64" height="64" viewBox="0 0 64 64"/);
  assert.deepEqual([...svg.matchAll(/<([a-zA-Z]+)\b/g)].map(match => match[1]), ['svg','rect','path','path']);
  assert.doesNotMatch(svg, /filter|image|font|script|href|url\(|animate|foreignObject/i);
  assert.match(svg, /x="21" y="26" width="22" height="12"/);
  assert.match(svg, /stroke-width="2"/);
  assert.match(svg, /M40 25V29M38 27H42/);
});
test('quest core has zero I/O, display, input or framework dependency', () => {
  assert.doesNotMatch(read('quest.lisp'), /\((?:require|load|display|make-image|make-sprite|input-read-event|ui-[\w!?-]+|call-with-input-file)\b/);
  const init = read('init.lisp');
  assert.doesNotMatch(init, /wooden-keepsake|svg-load|svg-render|make-image|with-input-events/);
});
