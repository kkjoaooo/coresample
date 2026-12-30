#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const HELP = `coresample: draw a git repository as a geological cross-section

Usage
  coresample [target] [options]

Target
  A folder (default: the current one), a git URL, or owner/repo on GitHub

Options
  -o, --out <file>       Where to write. The extension picks the format:
                         .svg, .html or .json (default: coresample.svg)
  -t, --theme <name>     day or night (default: day)
  -x, --exclude <glob>   Leave out matching paths. Repeat for more
      --max-files <n>    Survey a sample above this many files (default: 2500)
      --all              Survey every file, however long it takes
      --no-code          Keep code lines and commit messages out of the result
      --name <text>      Use another title
  -q, --quiet            Write the file and print nothing
  -h, --help             Show this help
  -v, --version          Show the version

Examples
  npx coresample
  npx coresample expressjs/express -o express.html
  npx coresample . --theme night --exclude "docs/**"
`;

class UsageError extends Error {}
let temp = null;
const cleanup = () => { if (temp) { try { rmSync(temp, { recursive: true, force: true, maxRetries: 5 }); } catch {} temp = null; } };
process.on('exit', cleanup);
process.on('SIGINT', () => { process.stderr.write('\n'); process.exit(130); });

function remoteUrl(target) {
  if (/^https?:\/\/|^ssh:\/\/|^git@[\w.-]+:/.test(target)) return target;
  if (/^[\w-]+\/[\w.-]+$/.test(target)) return `https://github.com/${target}.git`;
  return null;
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        out: { type: 'string', short: 'o', default: 'coresample.svg' },
        theme: { type: 'string', short: 't', default: 'day' },
        exclude: { type: 'string', short: 'x', multiple: true, default: [] },
        'max-files': { type: 'string', default: '2500' },
        all: { type: 'boolean' }, 'no-code': { type: 'boolean' }, name: { type: 'string' },
        quiet: { type: 'boolean', short: 'q' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (e) { throw new UsageError(e.message); }
  const { values: o, positionals } = parsed;
  if (o.help) return void process.stdout.write(HELP);
  if (o.version) return void console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  if (positionals.length > 1) throw new UsageError('Give one target at a time.');
  if (!['day', 'night'].includes(o.theme)) throw new UsageError(`Unknown theme "${o.theme}". Use day or night.`);
  const format = /\.(svg|html|json)$/i.exec(o.out)?.[1].toLowerCase();
  if (!format) throw new UsageError('--out must end in .svg, .html or .json.');
  const maxFiles = o.all ? Infinity : Number(o['max-files']);
  if (!(maxFiles >= 1) || (!o.all && !Number.isInteger(maxFiles))) throw new UsageError('--max-files must be a whole number above 0.');

  const { git } = await import('../src/git.js');
  const { survey, renderSvg, renderHtml, renderTerminal } = await import('../src/index.js');
  const live = process.stderr.isTTY && !o.quiet;
  const status = (t) => { if (live) process.stderr.write(`\r\x1b[2K${t}`); };

  const target = positionals[0] ?? '.';
  let dir = resolve(target), name = o.name;
  if (!existsSync(dir)) {
    const url = remoteUrl(target);
    if (!url) throw new UsageError(`"${target}" is not a folder, a git URL or an owner/repo name.`);
    temp = await mkdtemp(join(tmpdir(), 'coresample-'));
    status(`Cloning ${target}`);
    await git(['clone', '--quiet', '--no-checkout', '--single-branch', '--', url, temp]);
    dir = temp;
    name ??= /([^/:]+?)(\.git)?\/?$/.exec(url)[1];
  }
  let shown = 0;
  const s = await survey(dir, {
    maxFiles, exclude: o.exclude, code: !o['no-code'], name,
    onProgress: (done, total) => { if (Date.now() - shown > 80) { shown = Date.now(); status(`Drilling ${done} of ${total} files`); } },
  });
  status('');
  const svg = format === 'json' ? '' : renderSvg(s, { theme: o.theme });
  const body = format === 'json' ? `${JSON.stringify(s, null, 2)}\n` : format === 'html' ? renderHtml(s, svg) : svg;
  const file = resolve(o.out);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, body);
  if (o.quiet) return;
  const color = !process.env.NO_COLOR && (process.stdout.isTTY || !!process.env.FORCE_COLOR);
  process.stdout.write(renderTerminal(s, { color, columns: process.stdout.columns ?? 80 }));
  if (s.failed) console.log(`\n ${s.failed} files could not be read and were left out.`);
  console.log(`\n Saved ${file}\n`);
}

main().catch((e) => {
  if (process.stderr.isTTY) process.stderr.write('\r\x1b[2K');
  console.error(`coresample: ${e.message}`);
  if (e instanceof UsageError) console.error('Run "coresample --help" to see the options.');
  process.exitCode = e instanceof UsageError ? 2 : 1;
});
