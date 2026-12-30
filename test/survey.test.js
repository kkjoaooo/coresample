import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { survey, renderSvg, renderHtml, renderTerminal } from '../src/index.js';
import { buildGeometry } from '../src/geometry.js';
import { makeRepo, lines } from './helpers.js';

const CLI = fileURLToPath(new URL('../bin/coresample.js', import.meta.url));
const run = (args, cwd) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });

test('surveys layers, fossils and extinctions', { concurrency: true }, async (t) => {
  const { dir, commit } = makeRepo(t);
  commit('2018-03-01', { 'src/old.js': lines(50, 'ancient'), 'lib/dead.js': lines(900, 'dino'), LICENSE: 'free\n' }, { author: 'Grace' });
  commit('2020-05-01', { 'lib/dead.js': null }, { message: 'Remove <b>dinosaurs</b>' });
  commit('2022-05-01', { 'src/new.js': lines(150, 'modern'), 'docs/guide.md': 'A guide for people\n' });
  const s = await survey(dir, { name: 'demo' });
  assert.equal(s.totalLines, 201);
  assert.deepEqual(s.eras.map((e) => [e.label, e.lines]), [['Jan to Jun 2018', 50], ['Jan to Jun 2022', 151]]);
  assert.equal(s.authors, 2);
  assert.equal(s.commits, 3);
  assert.deepEqual([s.fossils[0].path, s.fossils[0].line, s.fossils[0].author], ['src/old.js', 1, 'Grace']);
  assert.equal(s.extinctions.length, 1);
  assert.equal(s.extinctions[0].removed, 900);
  assert.equal(s.regions.reduce((n, r) => n + r.lines, 0), s.totalLines);

  const svg = renderSvg(s);
  assert.equal(svg, renderSvg(await survey(dir, { name: 'demo' })), 'output is reproducible');
  assert.ok(!svg.includes('<b>') && !/NaN|undefined|Infinity/.test(svg));
  assert.ok(renderHtml(s, svg).includes('Save as PNG'));
  assert.ok(!renderTerminal(s, { color: false }).includes('\x1b'));

  const geo = buildGeometry(s);
  for (let u = 0; u <= 1; u += 0.05) for (let e = 0; e < s.eras.length; e++) assert.ok(geo.boundary(e + 1, u) >= geo.boundary(e, u), 'layers never cross');

  const secret = renderSvg(await survey(dir, { name: 'demo', code: false }));
  assert.ok(!secret.includes('ancient') && !secret.includes('dinosaurs'));
  assert.deepEqual((await survey(dir, { exclude: ['docs/**'] })).regions.map((r) => r.name).filter((r) => r.startsWith('docs')), []);
  assert.equal((await survey(dir, { maxFiles: 1 })).sampled, true);
});

test('handles a one-line repository and odd file names', async (t) => {
  const { dir, commit } = makeRepo(t);
  commit('2024-01-01', { 'olá mundo & [x].js': 'const greeting = 1;' });
  const s = await survey(dir);
  assert.equal(s.totalLines, 1);
  assert.equal(s.fossils[0].path, 'olá mundo & [x].js');
  assert.ok(!/NaN|undefined/.test(renderSvg(s, { theme: 'night' })));
});

test('ignores uncommitted edits, binaries and a broken ignore-revs file', async (t) => {
  const { dir, commit } = makeRepo(t);
  commit('2024-01-01', { 'a.js': lines(10), 'b.dat': Buffer.from([0, 1, 2, 0, 10, 10]), '.git-blame-ignore-revs': 'not a revision\n' });
  const { writeFileSync } = await import('node:fs');
  writeFileSync(join(dir, 'a.js'), lines(99));
  assert.equal((await survey(dir)).totalLines, 11);
});

test('the command line explains its mistakes', async (t) => {
  const { dir, git, commit } = makeRepo(t);
  assert.match(run([], dir).stderr, /no commits yet/);
  commit('2024-01-01', { 'a.js': lines(5) });
  commit('2024-01-02', { 'a.js': lines(6) });
  assert.equal(run(['--help'], dir).status, 0);
  assert.equal(run(['--version'], dir).stdout.trim(), JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version);
  assert.equal(run(['--theme', 'pink'], dir).status, 2);
  assert.equal(run(['--bogus'], dir).status, 2);
  assert.equal(run(['--max-files', '0'], dir).status, 2);
  assert.match(run(['no-such-place'], dir).stderr, /not a folder, a git URL/);
  const ok = run(['-o', 'deep/er/x.html'], dir);
  assert.equal(ok.status, 0, ok.stderr);
  assert.ok(existsSync(join(dir, 'deep/er/x.html')));
  assert.equal(run(['-q', '-o', 'x.json'], dir).stdout, '');
  git(['clone', '-q', '--depth', '1', `file:///${dir.replace(/\\/g, '/').replace(/^\//, '')}`, 'shallow']);
  assert.match(run(['shallow'], dir).stderr, /shallow clone/);
});
