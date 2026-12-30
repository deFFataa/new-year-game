import { z } from "zod";

// A merge spans a rectangle of ordinary grid cells, starting at a zero-based column and row.
export type Merge = [number, number, number, number];
export const outputSchema = z
  .object({
    width: z.number().int().min(64).max(8192),
    height: z.number().int().min(64).max(8192),
    ppi: z.number().int().min(72).max(1200),
  })
  .refine((s) => s.width * s.height <= 16_000_000);
export type OutputSize = z.infer<typeof outputSchema>;
export type Grid = {
  output?: OutputSize;
  cols: number;
  rows: number;
  gap: number;
  merges?: Merge[];
};
export type NamedLayout = { name: string; grid: Grid };
function preset(
  name: string,
  cols: number,
  rows: number,
  ...merges: Merge[]
): NamedLayout {
  return { name, grid: { cols, rows, gap: 24, merges } };
}
export const presets = [
  preset("Strip", 1, 4),
  preset("1 × 1", 1, 1),
  preset("2 × 2", 2, 2),
  preset("3 × 3", 3, 3),
  preset("4 × 4", 4, 4),
  preset("Duo", 2, 1),
  preset("Stack", 1, 2),
  preset("Triptych", 1, 3),
  preset("Six", 2, 3),
  preset("Eight", 2, 4),
  preset("Banner", 2, 2, [0, 0, 2, 1]),
  preset("Finale", 2, 2, [0, 1, 2, 1]),
  preset("Portrait", 2, 2, [0, 0, 1, 2]),
  preset("Cover", 3, 3, [0, 0, 3, 2]),
  preset("Feature", 3, 3, [0, 0, 2, 2]),
  preset(
    "Center",
    4,
    4,
    [1, 1, 2, 2],
    [0, 0, 2, 1],
    [2, 0, 2, 1],
    [0, 3, 2, 1],
    [2, 3, 2, 1],
    [0, 1, 1, 2],
    [3, 1, 1, 2],
  ),
  preset("Steps", 3, 3, [0, 0, 2, 1], [1, 1, 2, 1], [0, 2, 2, 1]),
  preset("Cinema", 2, 4, [0, 0, 2, 1], [0, 3, 2, 1]),
  preset(
    "Mosaic",
    4,
    4,
    [0, 0, 2, 2],
    [2, 2, 2, 2],
    [2, 0, 2, 1],
    [0, 3, 2, 1],
  ),
  preset("Bookends", 4, 2, [0, 0, 1, 2], [3, 0, 1, 2]),
  preset("Postcard", 1, 3, [0, 0, 1, 2]),
  preset("Twins", 3, 1, [1, 0, 2, 1]),
  preset("Trio", 3, 1),
  preset("Spotlight", 3, 3, [0, 0, 2, 3]),
  preset("Panorama", 3, 3, [0, 1, 3, 2]),
  preset("Tandem", 3, 2, [0, 0, 2, 1], [1, 1, 2, 1]),
  preset("Cross", 3, 3, [0, 0, 2, 1], [2, 0, 1, 2], [0, 1, 1, 2], [1, 2, 2, 1]),
  preset("Gallery", 4, 3, [0, 0, 4, 2]),
  preset("Stage", 4, 3, [0, 0, 1, 3], [1, 0, 2, 2], [3, 0, 1, 3]),
  preset("Reel", 3, 4, [0, 0, 3, 1], [0, 3, 3, 1]),
  preset(
    "Window",
    4,
    4,
    [1, 0, 2, 2],
    [1, 2, 2, 2],
    [0, 0, 1, 2],
    [3, 2, 1, 2],
  ),
  preset("Album", 3, 4),
];
export const defaultGrid = presets[0].grid;
export function photoCount(g: Grid) {
  return (
    g.cols * g.rows -
    (g.merges ?? []).reduce((n, [, , w, h]) => n + w * h - 1, 0)
  );
}
export function samePattern(a: Grid, b: Grid) {
  return (
    a.cols === b.cols &&
    a.rows === b.rows &&
    JSON.stringify(a.merges ?? []) === JSON.stringify(b.merges ?? [])
  );
}

// Preview, capture, pointer selection and export all use the same reading order.
const indices = new WeakMap<
  Grid,
  { slots: Uint32Array; starts: Uint32Array; spans: Map<number, Merge> }
>();
function compile(grid: Grid) {
  const cached = indices.get(grid);
  if (cached) return cached;
  const slots = new Uint32Array(grid.cols * grid.rows),
    starts = new Uint32Array(photoCount(grid));
  const spans = new Map<number, Merge>();
  for (const merge of grid.merges ?? []) {
    const [x, y, w, h] = merge;
    const start = y * grid.cols + x;
    spans.set(start, merge);
    for (let r = y; r < y + h; r++)
      slots.fill(start + 1, r * grid.cols + x, r * grid.cols + x + w);
  }
  let index = 0;
  for (let i = 0; i < slots.length; i++) {
    const first = slots[i] - 1;
    if (first >= 0 && first !== i) slots[i] = slots[first];
    else {
      starts[index] = i;
      slots[i] = index++;
    }
  }
  const result = { slots, starts, spans };
  indices.set(grid, result);
  return result;
}
export function slotAt(grid: Grid, raw: number) {
  return grid.merges?.length ? compile(grid).slots[raw] : raw;
}
export function spanAt(grid: Grid, index: number): Merge {
  const data = grid.merges?.length ? compile(grid) : undefined;
  const start = data?.starts[index] ?? index;
  return (
    data?.spans.get(start) ?? [
      start % grid.cols,
      Math.floor(start / grid.cols),
      1,
      1,
    ]
  );
}
export function combine(grid: Grid, first: number, last: number) {
  const x = Math.min(first % grid.cols, last % grid.cols),
    y = Math.floor(Math.min(first, last) / grid.cols);
  const w = Math.abs((first % grid.cols) - (last % grid.cols)) + 1,
    h = Math.floor(Math.max(first, last) / grid.cols) - y + 1;
  const merges = (grid.merges ?? []).filter(
    ([a, b, c, d]) => a + c <= x || a >= x + w || b + d <= y || b >= y + h,
  );
  if (first !== last) merges.push([x, y, w, h]);
  merges.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return { ...grid, merges };
}

const integer = z.number().int().nonnegative();
const gridSchema = z
  .object({
    output: outputSchema.optional(),
    cols: integer.min(1).max(1200),
    rows: integer.min(1).max(1500),
    gap: integer.max(48),
    merges: z
      .array(z.tuple([integer, integer, integer.min(1), integer.min(1)]))
      .optional(),
  })
  .refine((g) => {
    if (!g.merges?.length) return true;
    const used = new Uint8Array(g.rows * g.cols);
    for (const [x, y, w, h] of g.merges) {
      if (x + w > g.cols || y + h > g.rows || w * h === 1) return false;
      for (let r = y; r < y + h; r++)
        for (let c = x; c < x + w; c++) {
          const i = r * g.cols + c;
          if (used[i]) return false;
          used[i] = 1;
        }
    }
    return true;
  });
export const layoutSchema = z.object({
  name: z.string().trim().min(1).max(36),
  grid: gridSchema,
});
