import { hash } from './survey.js';

/** Layers are compressed so that a thin old layer is still visible. */
export const EXPONENT = 0.6;

/**
 * Turn a survey into a continuous cross-section.
 * Everything is in unit space: u runs left to right, heights run from 0 (floor) to 1 (tallest hill).
 */
export function buildGeometry(s) {
  const n = s.eras.length;
  const seed = hash(s.name) % 1000;
  const weights = s.regions.map((r) => Math.sqrt(r.lines));
  const sum = weights.reduce((a, b) => a + b, 0);
  const min = 0.75 / weights.length;
  const raw = weights.map((w) => Math.max(min, w / sum));
  const rawSum = raw.reduce((a, b) => a + b, 0);
  let x = 0;
  const biggest = Math.max(...s.regions.map((r) => r.lines));
  const columns = s.regions.map((r, i) => {
    const width = raw[i] / rawSum;
    const c = { left: x, width, center: x + width / 2 };
    x += width;
    const height = 0.5 + 0.44 * Math.sqrt(r.lines / biggest);
    const thick = r.layers.map((l) => l ** EXPONENT);
    const total = thick.reduce((a, b) => a + b, 0) || 1;
    c.thick = thick.map((t) => (t / total) * height);
    return c;
  });

  const wave = (u, k) => Math.sin(u * 9 + seed + k * 0.55) * 0.6 + Math.sin(u * 23 + seed * 2 + k * 0.9) * 0.28 + Math.sin(u * 51 + seed * 3 + k) * 0.12;
  const thicknessAt = (era, u) => {
    const last = columns.length - 1;
    if (u <= columns[0].center) return columns[0].thick[era];
    if (u >= columns[last].center) return columns[last].thick[era];
    let i = 0;
    while (columns[i + 1].center < u) i++;
    const t = (u - columns[i].center) / (columns[i + 1].center - columns[i].center);
    const e = t * t * (3 - 2 * t);
    return columns[i].thick[era] * (1 - e) + columns[i + 1].thick[era] * e;
  };
  /** Height of the boundary above `count` layers. boundary(0) is bedrock, boundary(n) is the surface. */
  const boundary = (count, u) => {
    let h = 0.05 + 0.022 * wave(u, 0);
    for (let e = 0; e < count; e++) h += thicknessAt(e, u) * (1 + 0.1 * wave(u + e * 0.13, e));
    return h;
  };
  const heightAtTime = (time, u) => {
    let e = n - 1;
    while (e > 0 && s.eras[e].start > time) e--;
    const { start, end } = s.eras[e];
    const f = Math.min(1, Math.max(0, (time - start) / (end - start)));
    const low = boundary(e, u);
    return low + (boundary(e + 1, u) - low) * f;
  };
  return { columns, boundary, heightAtTime };
}
