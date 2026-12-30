import { buildGeometry } from './geometry.js';
import { colorOf } from './style.js';
import { clean, cut, cutStart, date, num, percent, summary } from './format.js';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(';');

export function renderTerminal(s, { color = true, columns = 80 } = {}) {
  const width = Math.max(24, Math.min(columns - 2, 96)), rows = 17;
  const geo = buildGeometry(s), n = s.eras.length;
  const paint = (hex, t) => (color ? `\x1b[38;2;${rgb(hex)}m${t}\x1b[0m` : t);
  const bold = (t) => (color ? `\x1b[1m${t}\x1b[0m` : t);
  const glyphs = '.:-=+*%#ox~^"&@$';
  const at = (u, h) => {
    if (h > geo.boundary(n, u)) return -2;
    if (h < geo.boundary(0, u)) return -1;
    let e = 0;
    while (e < n - 1 && geo.boundary(e + 1, u) < h) e++;
    return e;
  };
  const hexOf = (k) => (k === -1 ? '#4A5560' : colorOf(k, n));
  const out = ['', ` ${bold(cut(s.name, 60))}`, ...summary(s).map((l) => ` ${l}.`), ''];
  for (let r = 0; r < rows; r++) {
    let row = ' ';
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const top = at(u, (1.02 * (rows - r - 0.25)) / rows), low = at(u, (1.02 * (rows - r - 0.75)) / rows);
      if (!color) row += low === -2 ? ' ' : low === -1 ? '/' : glyphs[n - 1 - low];
      else if (low === -2) row += ' ';
      else if (top === -2) row += paint(hexOf(low), '▄');
      else row += `\x1b[38;2;${rgb(hexOf(top))};48;2;${rgb(hexOf(low))}m▀\x1b[0m`;
    }
    out.push(row.trimEnd());
  }
  out.push('');
  for (let e = n - 1; e >= 0; e--) {
    const era = s.eras[e];
    out.push(` ${color ? paint(colorOf(e, n), '██') : `${glyphs[n - 1 - e]} `} ${era.label.padEnd(18)} ${percent(era.share).padStart(6)}  ${era.language}`);
  }
  const oldest = s.fossils[0];
  if (oldest) {
    out.push('', ` ${bold(s.sampled ? 'Oldest line found in the sample' : 'Oldest line still alive')}`);
    if (oldest.text) out.push(`   ${cut(oldest.text, width - 4)}`);
    out.push(`   ${cutStart(oldest.path, 50)}:${oldest.line}, ${date(oldest.time)}, by ${clean(oldest.author)}`);
  }
  if (s.extinctions.length) {
    out.push('', ` ${bold('Extinctions')}`);
    for (const x of s.extinctions) out.push(`   ${date(x.time)}, ${num(x.removed)} lines gone${x.subject ? `: ${cut(x.subject, 40)}` : ''}`);
  }
  return `${out.join('\n')}\n`;
}
