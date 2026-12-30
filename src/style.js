// The first fourteen colours follow the International Chronostratigraphic Chart,
// youngest first (Quaternary to Proterozoic), toned down so that they sit together.
export const STRATA = ['#F3EC93', '#F2D64B', '#F0A464', '#93C464', '#4FB0C4', '#8A5AA0', '#DE6A50', '#76A79C', '#C68F4A', '#B5D9B8', '#2F8F78', '#87A066', '#EFC98A', '#D2607F'];

export const THEMES = {
  day: { sky: '#D3E6EC', paper: '#FFFFFF', ink: '#1D2B36', soft: '#52636F', rock: '#4A5560', rockLine: '#27323C', leaf: '#3D7A4B', bone: '#FFFFFF', event: '#1D2B36' },
  night: { sky: '#16283D', paper: '#0F1C2B', ink: '#EAF1F5', soft: '#A3B5C2', rock: '#2B3947', rockLine: '#0B1520', leaf: '#5FA36C', bone: '#FFFFFF', event: '#0B1520' },
};

/** Lithology fills, handed to languages in order of size. */
export const ROCKS = ['shale', 'sandstone', 'limestone', 'conglomerate', 'volcanic', 'gneiss'];

export function rocksFor(regions) {
  const total = new Map();
  for (const r of regions) if (r.language !== 'Other') total.set(r.language, (total.get(r.language) ?? 0) + r.lines);
  const order = [...total].sort((a, b) => b[1] - a[1]).map(([l]) => l);
  return new Map(order.slice(0, ROCKS.length).map((l, i) => [l, ROCKS[i]]));
}
/** Colours follow age: the youngest layer is always Quaternary yellow. */
export const colorOf = (era, count) => STRATA[Math.min(STRATA.length - 1, count - 1 - era)];
