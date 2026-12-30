import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBlame, makeEras, makeRegions, isSpecimen } from '../src/survey.js';
import { languageOf, isSkipped } from '../src/files.js';
import { clean, esc, place, duration } from '../src/format.js';

const at = (s) => Date.parse(`${s}T00:00:00Z`) / 1000;

test('parseBlame reuses commit details that git prints only once', () => {
  const a = 'a'.repeat(40), b = 'b'.repeat(40);
  const out = parseBlame(`${a} 1 1 2\nauthor Ada\nauthor-time 1000000000\ncommitter-time 1000000000\nsummary x\nfilename f\n${b} 1 3 1\nauthor Bob\nauthor-time 1100000000\ncommitter-time 1100000000\nfilename f\n${a} 5 4 3\nfilename f\n`);
  assert.deepEqual(out.map((g) => [g.author, g.start, g.count, g.time]), [['Ada', 1, 2, 1e9], ['Bob', 3, 1, 11e8], ['Ada', 4, 3, 1e9]]);
});

test('parseBlame distrusts impossible author dates', () => {
  const blame = (t) => parseBlame(`${'a'.repeat(40)} 1 1 1\nauthor A\nauthor-time ${t}\ncommitter-time 1500000000\nfilename f\n`, 16e8)[0].time;
  assert.equal(blame(0), 15e8);
  assert.equal(blame(4e9), 15e8);
});

test('makeEras covers the whole history without gaps, at any scale', () => {
  for (const [a, b] of [['2024-01-01', '2024-01-01'], ['2024-01-01', '2024-01-09'], ['2023-12-30', '2024-01-02'], ['2024-01-31', '2024-03-01'], ['2024-01-05', '2024-09-01'], ['2021-11-30', '2024-02-01'], ['2009-06-01', '2026-12-30'], ['1980-01-01', '2026-12-30']]) {
    const eras = makeEras(at(a), at(b));
    assert.ok(eras.length <= 14, `${a} to ${b} gives ${eras.length} layers`);
    assert.ok(eras[0].start <= at(a) && eras.at(-1).end > at(b), `${a} to ${b} is covered`);
    eras.slice(1).forEach((e, i) => assert.equal(e.start, eras[i].end));
    assert.equal(new Set(eras.map((e) => e.label)).size, eras.length);
  }
});

test('labels stay inside the years the repository has lived', () => {
  const labels = makeEras(at('2009-06-01'), at('2026-12-30')).map((e) => e.label);
  assert.equal(labels[0], '2009');
  assert.equal(labels.at(-1), '2026');
});

test('makeRegions opens a dominant folder and keeps every line', () => {
  const files = ['a', 'b', 'c'].map((d) => ({ path: `src/${d}/x.js`, lines: 100 })).concat({ path: 'readme.md', lines: 5 });
  const regions = makeRegions(files);
  assert.deepEqual(regions.map((r) => r.name).sort(), ['src/a', 'src/b', 'src/c', 'top level']);
  const many = makeRegions(Array.from({ length: 30 }, (_, i) => ({ path: `d${i}/x.js`, lines: i + 1 })));
  assert.equal(many.length, 8);
  assert.equal(many.at(-1).name, 'elsewhere');
  assert.equal(many.reduce((s, r) => s + r.lines, 0), 465);
});

test('specimens never include likely secrets, noise or licence text', () => {
  assert.ok(isSpecimen('function hello(world) {'));
  for (const bad of ['', '}', '################ X', 'const apiKey = "abc"', 'password: hunter2', 'authors = ["Ada <ada@example.com>"]', `x = "${'aB3'.repeat(14)}"`, ' * Copyright (c) 2009 Someone']) assert.ok(!isSpecimen(bad), bad);
});

test('files are classified', () => {
  assert.equal(languageOf('a/b.test.ts'), 'TypeScript');
  assert.equal(languageOf('Makefile'), 'Make');
  assert.equal(languageOf('.env'), 'Other');
  assert.ok(isSkipped('web/node_modules/x/index.js') && isSkipped('package-lock.json') && isSkipped('LICENSE'));
  assert.ok(!isSkipped('src/licensing.js') && !isSkipped('src/distance.js'));
});

test('hostile text is defused', () => {
  assert.equal(clean('\x1b[31mred\x07\u202e'), '[31mred');
  assert.ok(!/[<>"']/.test(esc(`<script>"'`)));
});

test('small formatting helpers', () => {
  assert.equal(place('test/acceptance', 12), 'acceptance');
  assert.equal(place('src', 12), 'src');
  assert.equal(duration(86400 * 365.25 * 3), '3 years');
});
