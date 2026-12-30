import { buildGeometry } from './geometry.js';
import { hash } from './survey.js';
import { THEMES, colorOf, rocksFor } from './style.js';
import { esc, cut, cutStart, place, date, num, percent, summary, plural } from './format.js';

const W = 1600, H = 1060;
const X0 = 48, X1 = 1140, FLOOR = 800, RISE = 470;
const KEY = 1212;
const SANS = `'Gill Sans','Gill Sans MT','Gill Sans Nova','Avenir Next','Segoe UI','Trebuchet MS',sans-serif`;
const MONO = `ui-monospace,'Cascadia Mono',Consolas,Menlo,monospace`;
const f = (n) => +n.toFixed(1);

const PATTERNS = {
  shale: [34, 12, '<path d="M2 3h13M19 9h13"/>'],
  sandstone: [16, 14, '<path d="M3 3h.1M11 10h.1" stroke-width="2.4"/>'],
  limestone: [38, 24, '<path d="M0 .6h38M0 12.6h38M9 0v12M28 12v12"/>'],
  conglomerate: [36, 26, '<ellipse cx="9" cy="8" rx="5.5" ry="3.6"/><ellipse cx="26" cy="18" rx="6.5" ry="4.2"/><circle cx="26" cy="5" r="1.8"/><circle cx="8" cy="20" r="2"/>'],
  volcanic: [28, 24, '<path d="M4 4l3.5 6 3.5-6M18 15l3.5 6 3.5-6"/>'],
  gneiss: [44, 14, '<path d="M0 7q11-7 22 0t22 0"/>'],
};

/** Fossils drawn around 0,0 in a box of about 48 units. */
const FOSSILS = [
  () => { // ammonite
    let spiral = '', ribs = '';
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 5.2, r = 2 * Math.exp(a * 0.148);
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      spiral += `${i ? 'L' : 'M'}${f(x)} ${f(y)}`;
      if (i > 44 && i % 4 === 0) { const q = r * 0.66; ribs += `M${f(x)} ${f(y)}L${f(Math.cos(a + 0.12) * q)} ${f(Math.sin(a + 0.12) * q)}`; }
    }
    return `<path d="${spiral}"/><path d="${ribs}" stroke-width="1.3"/>`;
  },
  () => { // trilobite
    let ribs = '';
    for (let i = 0; i < 8; i++) { const y = -7 + i * 3.7, w = 14.5 - i * 1.25; ribs += `M${f(-w)} ${f(y + 2.5)}Q${f(-w / 2)} ${f(y - 1.5)} 0 ${f(y)}Q${f(w / 2)} ${f(y - 1.5)} ${f(w)} ${f(y + 2.5)}`; }
    return `<path d="M-16-8C-16-28 16-28 16-8Q0-15-16-8Z"/><path d="${ribs}M-4.5-10L-2.5 23M4.5-10L2.5 23"/><path d="M-5 22Q0 28 5 22"/><path d="M-9-15h.1M9-15h.1" stroke-width="4"/>`;
  },
  () => { // fern
    let d = 'M0 25Q3 0 0-25';
    for (let i = 0; i < 9; i++) { const y = 17 - i * 4.7, w = 15 - i * 1.45, x = 1.4; d += `M${x} ${f(y)}Q${f(w * 0.6)} ${f(y - 1)} ${f(w)} ${f(y - 7)}M${x} ${f(y)}Q${f(-w * 0.6)} ${f(y - 1)} ${f(-w)} ${f(y - 7)}`; }
    return `<path d="${d}"/>`;
  },
  () => { // fish
    let ribs = '';
    for (let i = 0; i < 7; i++) { const x = -6 + i * 3.6, w = 10 - Math.abs(i - 1.5) * 1.3; ribs += `M${f(x)} 0L${f(x + 3)} ${f(-w)}M${f(x)} 0L${f(x + 3)} ${f(w)}`; }
    return `<path d="M-11 0H20M-11-9Q-24-6-26 1Q-20 8-11 8Q-7 0-11-9Z"/><path d="${ribs}"/><path d="M20 0L28-10Q25 0 28 10Z"/><path d="M-18-1h.1" stroke-width="4"/>`;
  },
];

export function renderSvg(s, { theme = 'day' } = {}) {
  const c = THEMES[theme];
  const geo = buildGeometry(s);
  const n = s.eras.length;
  const rocks = rocksFor(s.regions);
  const px = (u) => X0 + u * (X1 - X0);
  const py = (h) => FLOOR - h * RISE;
  const STEPS = 180;
  const trace = (count, reverse) => {
    const pts = [];
    for (let i = 0; i <= STEPS; i++) pts.push(`${f(px(i / STEPS))} ${f(py(geo.boundary(count, i / STEPS)))}`);
    return (reverse ? pts.reverse() : pts).join('L');
  };
  const text = (x, y, size, content, attrs = '') => `<text x="${f(x)}" y="${f(y)}" font-size="${size}" ${attrs}>${esc(content)}</text>`;
  const soft = `fill="${c.soft}"`;
  const out = [];
  const [line1, line2] = summary(s);

  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${SANS}" fill="${c.ink}" role="img" aria-labelledby="t d">`,
    `<title id="t">${esc(`Geological cross-section of ${s.name}`)}</title><desc id="d">${esc(`${line1}. ${line2}. Oldest layer: ${s.eras[0].label}.`)}</desc><defs>`);
  for (const [id, [w, h, body]] of Object.entries(PATTERNS)) {
    out.push(`<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"><g fill="none" stroke="#16222C" stroke-opacity=".34" stroke-width="1.2" stroke-linecap="round">${body}</g></pattern>`);
  }
  out.push(`<clipPath id="ground"><path d="M${trace(n)}L${X1} ${FLOOR}L${X0} ${FLOOR}Z"/></clipPath></defs>`,
    `<rect width="${W}" height="${H}" fill="${c.paper}"/><rect width="${X1 + 36}" height="${FLOOR + 24}" fill="${c.sky}"/>`);

  // Title block
  const title = cut(s.name, 34);
  out.push(text(X0, 98, Math.min(76, 1500 / Math.max(1, [...title].length)), title, 'font-weight="600"'),
    text(X0, 138, 23, `${line1}.`), text(X0, 168, 23, `${line2}.`));

  // Strata, oldest first
  for (let e = 0; e < n; e++) {
    const era = s.eras[e], d = `M${trace(e)}L${trace(e + 1, true)}Z`;
    out.push(`<g><title>${esc(`${era.label}: ${s.sampled ? percent(era.share) : `${num(era.lines)} lines`}, mostly ${era.language}`)}</title><path d="${d}" fill="${colorOf(e, n)}" stroke="#16222C" stroke-opacity=".5" stroke-width="1"/></g>`);
  }
  // Rock texture changes from region to region. It must not swallow hover on the layers below.
  s.regions.forEach((r, i) => {
    const rock = rocks.get(r.language), col = geo.columns[i];
    if (rock) out.push(`<rect x="${f(px(col.left))}" y="${FLOOR - RISE * 1.15}" width="${f(col.width * (X1 - X0))}" height="${RISE * 1.15}" fill="url(#${rock})" clip-path="url(#ground)" pointer-events="none"/>`);
  });
  out.push(`<path d="M${trace(0)}L${X1} ${FLOOR}L${X0} ${FLOOR}Z" fill="${c.rock}"/>`);
  let hatch = '';
  for (let x = X0 - 40; x < X1; x += 13) hatch += `M${x} ${FLOOR}l44-44`;
  out.push(`<g clip-path="url(#ground)"><path d="M${trace(0)}L${X1} ${FLOOR}L${X0} ${FLOOR}Z" fill="none" stroke="${c.rockLine}" stroke-width="3"/></g>`);
  out.push(`<clipPath id="bed"><path d="M${trace(0)}L${X1} ${FLOOR}L${X0} ${FLOOR}Z"/></clipPath><path d="${hatch}" clip-path="url(#bed)" stroke="${c.rockLine}" stroke-opacity=".55" fill="none"/>`);
  out.push(`<path d="M${trace(n)}" fill="none" stroke="${c.leaf}" stroke-width="5" stroke-linejoin="round"/>`);

  // Trees and place names
  s.regions.forEach((r, i) => {
    const col = geo.columns[i];
    const count = Math.min(14, Math.ceil(Math.sqrt(r.trees) * 1.6));
    let d = '';
    for (let k = 0; k < count; k++) {
      const jitter = (hash(`${r.name}${k}`) % 100) / 100;
      const u = col.left + col.width * (0.08 + (0.84 * (k + 0.2 + jitter * 0.6)) / count);
      const x = px(u), y = py(geo.boundary(n, u)), h = 13 + jitter * 12;
      d += `M${f(x)} ${f(y - h)}l${f(h * 0.3)} ${f(h * 0.8)}h${f(-h * 0.6)}zM${f(x - 1)} ${f(y - h * 0.3)}h2v${f(h * 0.3)}h-2z`;
    }
    let peak = 0;
    for (let k = 0; k <= 10; k++) peak = Math.max(peak, geo.boundary(n, col.left + (col.width * k) / 10));
    const x = px(col.center), y = py(peak) - 42;
    const label = place(r.name, Math.floor((col.width * (X1 - X0)) / 8.6));
    out.push(`<path d="${d}" fill="${c.leaf}"/><g><title>${esc(`${r.name}: ${num(r.lines)} lines${s.sampled ? ' in the sample' : ''}`)}</title>${text(x, y, 17, label, 'text-anchor="middle"')}</g><path d="M${f(x)} ${f(y + 7)}V${f(y + 15)}" stroke="${c.ink}" stroke-opacity=".5"/>`);
  });

  // Extinctions
  const letters = ['A', 'B', 'C'];
  let previous = -Infinity;
  s.extinctions.forEach((x, i) => {
    const pts = [];
    for (let k = 0; k <= STEPS; k++) pts.push(`${f(px(k / STEPS))} ${f(py(geo.heightAtTime(x.time, k / STEPS)))}`);
    const y0 = py(geo.heightAtTime(x.time, 1));
    const y = Math.min(FLOOR - 12 - (s.extinctions.length - 1 - i) * 28, Math.max(y0, previous + 28));
    previous = y;
    out.push(`<g><title>${esc(`Extinction ${letters[i]}, ${date(x.time)}: ${num(x.removed)} lines gone`)}</title><path d="M${pts.join('L')}" fill="none" stroke="${c.event}" stroke-width="4.5" stroke-linejoin="round"/><path d="M${X1} ${f(y0)}L${X1 + 10} ${f(y)}" stroke="${c.ink}" stroke-width="2"/><circle cx="${X1 + 22}" cy="${f(y)}" r="12" fill="${c.ink}"/><text x="${X1 + 22}" y="${f(y + 5.5)}" font-size="16" text-anchor="middle" fill="${c.paper}">${letters[i]}</text></g>`);
  });

  // Fossils in the ground
  s.fossils.forEach((fossil, i) => {
    const col = geo.columns[fossil.region];
    const u = col.center + col.width * (((hash(fossil.path) % 100) / 100 - 0.5) * 0.4);
    const low = geo.boundary(fossil.era, u), high = geo.boundary(fossil.era + 1, u);
    const x = px(u), y = Math.min(FLOOR - 30, py((low + high) / 2));
    out.push(`<g transform="translate(${f(x)} ${f(y)})"><title>${esc(`${fossil.path}:${fossil.line}, ${date(fossil.time)}`)}</title><circle r="27" fill="#16222C" stroke="${c.bone}" stroke-width="2"/><g transform="scale(.72)" fill="none" stroke="${c.bone}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${FOSSILS[i]()}</g></g>`);
  });

  // Key: the stratigraphic column
  out.push(text(KEY, 66, 24, 'Layers, newest on top', 'font-weight="600"'));
  const rowH = Math.min(34, 380 / n);
  for (let k = 0; k < n; k++) {
    const e = n - 1 - k, era = s.eras[e], y = 88 + k * rowH, mid = y + rowH / 2 + 6;
    const box = `x="${KEY}" y="${f(y)}" width="58" height="${f(rowH)}"`;
    out.push(`<rect ${box} fill="${colorOf(e, n)}" stroke="#16222C" stroke-opacity=".5"/>`,
      text(KEY + 72, mid, 17, era.label), text(KEY + 246, mid, 17, percent(era.share), 'text-anchor="end"'), s.sampled ? '' : text(KEY + 262, mid, 15, `${num(era.lines)} lines`, soft));
  }
  let y = 88 + n * rowH + 20;
  let slotNo = 0;
  for (const [language, rock] of rocks) {
    const x = KEY + (slotNo % 2) * 176;
    out.push(`<rect x="${x}" y="${f(y)}" width="34" height="22" fill="#E6EAEC" stroke="#16222C" stroke-opacity=".5"/><rect x="${x}" y="${f(y)}" width="34" height="22" fill="url(#${rock})"/>`, text(x + 44, y + 16, 16, cut(language, 14)));
    if (slotNo++ % 2) y += 30;
  }
  if (slotNo % 2) y += 30;
  y += 16;
  for (const row of ['Trees grow where files changed in the', '90 days before the last commit.', 'Thin layers are drawn thicker than scale.']) { out.push(text(KEY, y, 15, row, soft)); y += 19; }
  y += 20;
  if (s.extinctions.length) {
    out.push(text(KEY, y, 20, 'Extinctions', 'font-weight="600"'));
    y += 25;
    s.extinctions.forEach((x, i) => {
      out.push(text(KEY, y, 16, letters[i], 'font-weight="600"'), text(KEY + 22, y, 16, `${date(x.time)}, ${num(x.removed)} lines gone`));
      if (x.subject) out.push(text(KEY + 22, y + 18, 14, cut(x.subject, 44), soft));
      y += x.subject ? 43 : 26;
    });
  }

  // Specimens
  const slot = (W - X0 * 2) / 4;
  out.push(text(X0, 866, 24, s.sampled ? 'Oldest lines found in the sample' : 'Oldest lines still alive', 'font-weight="600"'));
  s.fossils.forEach((fossil, i) => {
    const x = X0 + i * slot;
    out.push(`<g transform="translate(${f(x + 32)} 930)"><circle r="32" fill="#16222C"/><g transform="scale(.86)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${FOSSILS[i]()}</g></g>`,
      text(x + 78, 916, 17, date(fossil.time), 'font-weight="600"'), text(x + 78, 938, 15, cut(`by ${fossil.author}`, 32), soft),
      text(x + 78, 958, 15, `${cutStart(fossil.path, 27)}:${fossil.line}`, soft));
    if (fossil.text) out.push(text(x, 994, 14, cut(fossil.text, 42), `font-family="${MONO}" xml:space="preserve"`));
  });
  const note = s.sampled ? ` from a sample of ${num(s.files)} of ${plural(s.totalFiles, 'file')}` : '';
  out.push(text(X0, 1036, 14, `Drilled at ${s.sha.slice(0, 7)} on ${date(s.asOf)}${note}`, soft), text(W - X0, 1036, 14, 'Made with coresample', `${soft} text-anchor="end"`), '</svg>');
  return out.join('\n');
}
