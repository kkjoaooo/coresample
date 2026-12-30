// Text comes from strangers' repositories: drop control and bidi characters before it reaches a terminal or an SVG.
export const clean = (t) => String(t).replace(/\t/g, ' ').replace(/[\p{Cc}\p{Cs}\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\ufffe\uffff]/gu, '');
export const esc = (t) => clean(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const num = (n) => Math.round(n).toLocaleString('en-US');
export const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export const cut = (t, max) => { const c = [...clean(t)]; return c.length <= max ? c.join('') : `${c.slice(0, max - 1).join('').trimEnd()}…`; };
export const cutStart = (t, max) => { const c = [...clean(t)]; return c.length <= max ? c.join('') : `…${c.slice(1 - max).join('')}`; };
/** Fit a path: whole, then its last folder, then cut. */
export const place = (path, max) => cut([...path].length <= max ? path : path.slice(path.lastIndexOf('/') + 1), max);
export const date = (t) => new Date(t * 1000).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
export const percent = (x) => (x < 0.001 ? '<0.1%' : `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`);
export function duration(seconds) {
  const days = seconds / 86400;
  if (days < 1) return 'less than a day';
  if (days < 60) return plural(Math.round(days), 'day');
  if (days < 700) return plural(Math.round(days / 30.44), 'month');
  return `${(days / 365.25).toFixed(1).replace(/\.0$/, '')} years`;
}
export function summary(s) {
  const about = s.sampled ? 'about ' : '';
  const lines = s.sampled ? (s.totalLines * s.totalFiles) / s.files : s.totalLines;
  return [
    `${about}${plural(s.sampled ? Number(lines.toPrecision(2)) : lines, 'surviving line')} from ${plural(s.commits, 'commit')} by ${plural(s.authors, 'person', 'people')}`.replace(/^a/, 'A'),
    `Half of the code is younger than ${s.medianAge < 86400 ? 'a day' : duration(s.medianAge)}`,
  ];
}
