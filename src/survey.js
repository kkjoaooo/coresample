import { availableParallelism } from 'node:os';
import { basename } from 'node:path';
import { existsSync } from 'node:fs';
import { git, gitText, pool } from './git.js';
import { languageOf, isCode, isSkipped, LOG_EXCLUDES } from './files.js';

const DAY = 86400;
const EARLIEST = Date.UTC(1980, 0, 1) / 1000;
const MAX_LAYERS = 14;
const MAX_REGIONS = 8;
const MAX_BYTES = 1024 * 1024;

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}

/** Parse `git blame --incremental` into [{time, start, count, author, sha}]. */
export function parseBlame(text, now = Infinity) {
  const commits = new Map();
  const groups = [];
  let group = null;
  for (const line of text.split('\n')) {
    if (!group) {
      const m = /^([0-9a-f]{40,64}) \d+ (\d+) (\d+)$/.exec(line);
      if (!m) continue;
      group = { sha: m[1], start: +m[2], count: +m[3] };
      if (!commits.has(group.sha)) commits.set(group.sha, {});
      continue;
    }
    const space = line.indexOf(' ');
    const key = space < 0 ? line : line.slice(0, space);
    const value = line.slice(space + 1);
    const commit = commits.get(group.sha);
    if (key === 'author') commit.author = value;
    else if (key === 'author-time') commit.authored = +value;
    else if (key === 'committer-time') commit.committed = +value;
    else if (key === 'filename') { groups.push(group); group = null; }
  }
  return groups.map((g) => {
    const c = commits.get(g.sha);
    // Clocks lie. Fall back to the committer date when the author date is impossible.
    const sane = c.authored >= EARLIEST && c.authored <= now;
    return { ...g, author: c.author ?? 'Unknown', time: sane ? c.authored : Math.min(c.committed, now) };
  });
}

/** Choose the finest calendar unit that still fits in MAX_LAYERS. */
export function makeEras(first, last) {
  const a = new Date(first * 1000), b = new Date(last * 1000);
  const month = (d) => d.getUTCFullYear() * 12 + d.getUTCMonth();
  const fmt = (m, opt) => new Date(Date.UTC(Math.floor(m / 12), m % 12, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', ...opt });
  const span = (last - first) / DAY;

  if (month(b) - month(a) < 3) {
    const step = [1, 2, 7, 14].find((s) => span / s < MAX_LAYERS - 1) ?? 14;
    const origin = Math.floor(first / DAY) * DAY;
    const n = Math.floor((last - origin) / (step * DAY)) + 1;
    return Array.from({ length: n }, (_, i) => {
      const start = origin + i * step * DAY;
      const day = new Date(start * 1000).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
      return { start, end: start + step * DAY, label: step === 1 ? `${day}, ${new Date(start * 1000).getUTCFullYear()}` : `From ${day}` };
    });
  }
  const step = [1, 3, 6, 12, 24, 36, 60, 120].find((s) => Math.floor(month(b) / s) - Math.floor(month(a) / s) < MAX_LAYERS) ?? 120;
  const eras = [];
  for (let k = Math.floor(month(a) / step); k <= Math.floor(month(b) / step); k++) {
    const m = k * step, y = Math.floor(m / 12);
    let label;
    if (step === 1) label = fmt(m, { month: 'short', year: 'numeric' });
    else if (step < 12) label = `${fmt(m, { month: 'short' })} to ${fmt(m + step - 1, { month: 'short', year: 'numeric' })}`;
    else {
      // Do not promise years the repository has not lived through.
      const from = Math.max(y, a.getUTCFullYear()), to = Math.min(y + step / 12 - 1, b.getUTCFullYear());
      label = from === to ? `${from}` : `${from} to ${to}`;
    }
    eras.push({ start: Date.UTC(y, m % 12, 1) / 1000, end: Date.UTC(y, (m % 12) + step, 1) / 1000, label });
  }
  return eras;
}

/** Group files into named regions, opening up any directory that swallows the map. */
export function makeRegions(files, max = MAX_REGIONS) {
  const total = files.reduce((s, f) => s + f.lines, 0);
  const group = (list, prefix) => {
    const map = new Map();
    for (const f of list) {
      const rest = f.path.slice(prefix.length);
      const slash = rest.indexOf('/');
      const key = slash < 0 ? prefix : prefix + rest.slice(0, slash + 1);
      const r = map.get(key) ?? { key, files: [], lines: 0, closed: slash < 0 };
      r.files.push(f); r.lines += f.lines;
      map.set(key, r);
    }
    return [...map.values()];
  };
  let regions = group(files, '');
  for (let guard = 0; guard < 24; guard++) {
    const big = regions.filter((r) => !r.closed).sort((a, b) => b.lines - a.lines)[0];
    if (!big || big.lines < total * 0.35) break;
    const parts = group(big.files, big.key);
    if (parts.length === 1 && parts[0].closed) { big.closed = true; continue; }
    regions = regions.filter((r) => r !== big).concat(parts);
  }
  regions.sort((a, b) => b.lines - a.lines);
  const keep = regions.length > max ? regions.slice(0, max - 1) : regions;
  const rest = regions.slice(keep.length);
  const named = keep.map((r) => ({ name: r.key ? r.key.replace(/\/$/, '') : 'top level', files: r.files, lines: r.lines }));
  named.sort((a, b) => (a.name < b.name ? -1 : 1));
  if (rest.length) named.push({ name: 'elsewhere', files: rest.flatMap((r) => r.files), lines: rest.reduce((s, r) => s + r.lines, 0) });
  return named;
}

const SECRETISH = /passw|secret|token|api[_-]?key|private[_-]?key|credential|BEGIN [A-Z ]*KEY|[A-Za-z0-9+/_-]{32,}/i;
/** Is this line worth putting in a museum? */
export function isSpecimen(line) {
  const t = line.trim();
  if (t.length < 10 || t.length > 160 || SECRETISH.test(t) || /\S@\w/.test(t)) return false;
  const letters = (t.match(/\p{L}/gu) ?? []).length;
  if (letters < 7 || letters < t.length * 0.4) return false;
  return !/copyright|licen[cs]e|permission|warrant|@generated|do not edit/i.test(t);
}

async function readLog(cwd) {
  const extinctions = [];
  const authors = new Set();
  let commits = 0, current = null, tail = '';
  const line = (l) => {
    if (l.startsWith('\x01')) {
      const [sha, time, author, subject] = l.slice(1).split('\x02');
      commits++; authors.add(author);
      current = { sha, time: +time, subject };
    } else if (current && l.includes('changed')) {
      const added = +(/(\d+) insertion/.exec(l)?.[1] ?? 0);
      const removed = +(/(\d+) deletion/.exec(l)?.[1] ?? 0);
      const net = removed - added;
      if (net > 100) {
        extinctions.push({ ...current, net });
        if (extinctions.length > 200) { extinctions.sort((a, b) => b.net - a.net); extinctions.length = 20; }
      }
    }
  };
  const decoder = new TextDecoder();
  await git(['log', '--no-merges', '-M', '--shortstat', '--format=%x01%H%x02%at%x02%aN%x02%s', 'HEAD', '--', '.', ...LOG_EXCLUDES], {
    cwd,
    onChunk: (chunk) => {
      const parts = (tail + decoder.decode(chunk, { stream: true })).split('\n');
      tail = parts.pop();
      parts.forEach(line);
    },
  });
  if (tail) line(tail);
  return { commits, authors: authors.size, extinctions: extinctions.sort((a, b) => b.net - a.net) };
}

/**
 * Survey a repository.
 * @param {string} dir any directory inside the repository
 * @param {{maxFiles?: number, exclude?: string[], code?: boolean, name?: string, onProgress?: (done: number, total: number) => void}} options
 */
export async function survey(dir, options = {}) {
  const { maxFiles = 2500, exclude = [], code = true, onProgress = () => {} } = options;
  let cwd;
  try {
    cwd = (await gitText(['rev-parse', '--show-toplevel'], { cwd: dir })).trim();
  } catch (e) {
    throw /not a git repository/i.test(e.message) ? new Error(`${dir} is not inside a git repository.`) : e;
  }
  let head;
  try {
    head = (await gitText(['log', '-1', '--format=%H %ct', 'HEAD'], { cwd })).trim().split(' ');
  } catch {
    throw new Error('This repository has no commits yet. Make one, then drill again.');
  }
  if ((await gitText(['rev-parse', '--is-shallow-repository'], { cwd })).trim() === 'true') {
    throw new Error('This is a shallow clone, so its history is missing. Run "git fetch --unshallow" (or set fetch-depth: 0 in actions/checkout).');
  }
  const [sha, asOf] = [head[0], +head[1]];
  let name = options.name;
  if (!name) {
    const remote = (await gitText(['config', '--get', 'remote.origin.url'], { cwd }).catch(() => '')).trim();
    name = /([^/:\\]+?)(\.git)?\/?$/.exec(remote)?.[1] || basename(cwd);
  }

  // -I leaves out binaries. Symlinks and submodules are filtered by mode.
  const text = new Set((await gitText(['grep', '-I', '-l', '-z', '-e', '', sha], { cwd }).catch(() => ''))
    .split('\0').filter(Boolean).map((p) => p.slice(sha.length + 1)));
  const pathspec = ['.', ...exclude.map((g) => `:(exclude,glob)${g}`)];
  const allowed = exclude.length
    ? new Set((await gitText(['ls-files', '-z', `--with-tree=${sha}`, '--', ...pathspec], { cwd })).split('\0'))
    : null;
  let paths = [];
  for (const row of (await gitText(['ls-tree', '-r', '-l', '-z', sha], { cwd })).split('\0')) {
    const m = /^(\d+) blob \S+ +(\d+)\t([\s\S]+)$/.exec(row);
    if (!m || m[1] === '120000' || +m[2] > MAX_BYTES) continue;
    if (text.has(m[3]) && !isSkipped(m[3]) && (!allowed || allowed.has(m[3]))) paths.push(m[3]);
  }
  if (!paths.length) throw new Error('No source files found at HEAD to survey.');
  const totalFiles = paths.length;
  if (totalFiles > maxFiles) paths = paths.sort((a, b) => hash(a) - hash(b)).slice(0, maxFiles);
  const sampled = paths.length < totalFiles;

  let ignore = [];
  if (existsSync(`${cwd}/.git-blame-ignore-revs`)) {
    ignore = ['--ignore-revs-file', '.git-blame-ignore-revs'];
    await git(['blame', '--incremental', ...ignore, sha, '--', paths[0]], { cwd }).catch(() => { ignore = []; });
  }

  const files = [];
  let done = 0, failed = 0;
  const blame = pool(paths, Math.max(2, availableParallelism()), async (path) => {
    try {
      const groups = parseBlame(await gitText(['blame', '--incremental', '-w', ...ignore, sha, '--', path], { cwd }), asOf + DAY);
      const lines = groups.reduce((s, g) => s + g.count, 0);
      if (lines) files.push({ path, groups, lines, lang: languageOf(path) });
    } catch { failed++; }
    onProgress(++done, paths.length);
  });
  const [log] = await Promise.all([readLog(cwd), blame]);
  if (!files.length) throw new Error('git blame returned nothing for this repository.');
  files.sort((a, b) => (a.path < b.path ? -1 : 1));

  let first = Infinity, last = 0, totalLines = 0;
  for (const f of files) for (const g of f.groups) {
    first = Math.min(first, g.time); last = Math.max(last, g.time); totalLines += g.count;
  }
  const allEras = makeEras(first, last);
  const eraOf = (t) => { let i = allEras.length - 1; while (i > 0 && allEras[i].start > t) i--; return i; };
  const regions = makeRegions(files);
  const tally = allEras.map(() => ({ lines: 0, langs: new Map() }));
  for (const r of regions) {
    r.layers = allEras.map(() => 0);
    r.trees = 0;
    const langs = new Map();
    for (const f of r.files) langs.set(f.lang, (langs.get(f.lang) ?? 0) + f.lines);
    r.language = [...langs].sort((a, b) => b[1] - a[1])[0][0];
    for (const f of r.files) {
      let newest = 0;
      for (const g of f.groups) {
        const i = eraOf(g.time);
        r.layers[i] += g.count; tally[i].lines += g.count;
        tally[i].langs.set(f.lang, (tally[i].langs.get(f.lang) ?? 0) + g.count);
        newest = Math.max(newest, g.time);
      }
      if (newest > asOf - 90 * DAY) r.trees++;
    }
  }
  const kept = allEras.map((_, i) => i).filter((i) => tally[i].lines > 0);
  const eras = kept.map((i) => {
    const langs = [...tally[i].langs].sort((a, b) => b[1] - a[1]);
    return { ...allEras[i], lines: tally[i].lines, share: tally[i].lines / totalLines, language: (langs.find(([l]) => isCode(l)) ?? langs[0])[0] };
  });
  for (const r of regions) r.layers = kept.map((i) => r.layers[i]);

  // Median age of a surviving line.
  const ages = files.flatMap((f) => f.groups.map((g) => [asOf - g.time, g.count])).sort((a, b) => a[0] - b[0]);
  let seen = 0, medianAge = 0;
  for (const [age, n] of ages) { seen += n; if (seen >= totalLines / 2) { medianAge = Math.max(0, age); break; } }

  // The oldest line overall, then the oldest line of other regions.
  const fossils = [];
  const candidates = regions.map((r, region) => ({
    region,
    groups: r.files.flatMap((f) => f.groups.map((g) => ({ ...g, path: f.path, code: isCode(f.lang) })))
      .sort((a, b) => a.time - b.time || b.code - a.code || (a.path < b.path ? -1 : a.path > b.path ? 1 : a.start - b.start)),
  }));
  for (const { region, groups } of candidates) {
    const cache = new Map();
    let tried = 0;
    search: for (const g of groups) {
      if (++tried > 400 || cache.size > 25) break;
      if (!cache.has(g.path)) cache.set(g.path, (await gitText(['show', `${sha}:${g.path}`], { cwd })).split('\n'));
      const lines = cache.get(g.path);
      for (let n = g.start; n < g.start + g.count; n++) {
        if (isSpecimen(lines[n - 1] ?? '')) {
          fossils.push({ region, time: g.time, era: kept.indexOf(eraOf(g.time)), path: g.path, line: n, author: g.author, sha: g.sha, text: code ? lines[n - 1].trim() : null });
          break search;
        }
      }
    }
  }
  fossils.sort((a, b) => a.time - b.time);

  const floor = Math.max(200, totalLines * 0.01);
  const extinctions = log.extinctions
    .filter((e) => e.net >= floor && e.time >= first && e.time <= asOf + DAY).slice(0, 3)
    .sort((a, b) => b.time - a.time)
    .map((e) => ({ sha: e.sha, time: e.time, removed: e.net, subject: code ? e.subject : null }));

  return {
    name, sha, asOf, first, last, totalLines, medianAge,
    commits: log.commits, authors: log.authors,
    files: files.length, totalFiles, sampled, failed,
    eras, fossils: fossils.slice(0, 4), extinctions,
    regions: regions.map(({ name, lines, language, layers, trees }) => ({ name, lines, language, layers, trees })),
  };
}
