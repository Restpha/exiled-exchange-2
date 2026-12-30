import { downsample, type Pixels, type Rect } from "./pixels";
import { RITUAL_COLUMNS, RITUAL_ROWS, type Grid } from "./ritual-window";

/** Item art is compared at this many pixels per cell of the inventory. */
export const ART_CELL = 12;

/** The picture of an item in a compact form, ready to be compared. */
export interface ItemArt {
  art: string;
  w: number;
  h: number;
  /** offsets of the pixels that the art covers, from its top left corner */
  offsets: Int32Array;
  /** their colors, 3 per pixel, around 0 and with a length of 1 */
  colors: Float32Array;
}

export interface FoundItem {
  x: number;
  y: number;
  w: number;
  h: number;
  /** null when it looks like no known item */
  art: string | null;
}

const GRID_WIDTH = RITUAL_COLUMNS * ART_CELL;
const GRID_HEIGHT = RITUAL_ROWS * ART_CELL;
const MIN_ALPHA = 77;
/** The size of a stack is written over the top left corner of the art. */
const STACK_SIZE_AREA = 4;

/** `rgba` has ART_CELL pixels per cell. */
export function prepareArt(
  art: string,
  w: number,
  h: number,
  rgba: ArrayLike<number>,
): ItemArt | null {
  const width = w * ART_CELL;
  const offsets: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < width * h * ART_CELL; i++) {
    const x = i % width;
    const y = Math.floor(i / width);
    const alpha = rgba[i * 4 + 3];
    if (alpha < MIN_ALPHA) continue;
    if (x < STACK_SIZE_AREA && y < STACK_SIZE_AREA) continue;
    offsets.push(y * GRID_WIDTH + x);
    for (let c = 0; c < 3; c++) {
      colors.push((rgba[i * 4 + c] * alpha) / 255);
    }
  }
  if (offsets.length < 12) return null;

  // The game draws an item darker when it is too expensive, and always over a
  // colored background, so only the differences within the art count
  const mean = [0, 0, 0];
  colors.forEach((color, i) => (mean[i % 3] += color / offsets.length));
  let square = 0;
  colors.forEach((color, i) => (square += (color - mean[i % 3]) ** 2));
  if (square === 0) return null;
  const length = Math.sqrt(square);
  return {
    art,
    w,
    h,
    offsets: Int32Array.from(offsets),
    colors: Float32Array.from(
      colors,
      (color, i) => (color - mean[i % 3]) / length,
    ),
  };
}

/** Returns how alike they are, up to 1, whatever the brightness is. */
function likeness(picture: Float32Array, start: number, item: ItemArt): number {
  const { offsets, colors } = item;
  let r = 0;
  let g = 0;
  let b = 0;
  let squares = 0;
  let product = 0;
  for (let i = 0; i < offsets.length; i++) {
    const at = (start + offsets[i]) * 3;
    const red = picture[at];
    const green = picture[at + 1];
    const blue = picture[at + 2];
    r += red;
    g += green;
    b += blue;
    squares += red * red + green * green + blue * blue;
    product +=
      red * colors[i * 3] +
      green * colors[i * 3 + 1] +
      blue * colors[i * 3 + 2];
  }
  const variance = squares - (r * r + g * g + b * b) / offsets.length;
  return variance > 1 ? product / Math.sqrt(variance) : 0;
}

/** Whether the best match is good enough, and clearly better than the next. */
function isSure(best: number, second: number): boolean {
  return (
    (best >= 0.9 && best - second >= 0.02) ||
    (best >= 0.8 && best - second >= 0.06) ||
    (best >= 0.62 && best - second >= 0.15)
  );
}

/** An empty cell is dark gray, and one with an item has a blue or red ground. */
function occupiedCells(picture: Float32Array): boolean[] {
  return Array.from({ length: RITUAL_COLUMNS * RITUAL_ROWS }, (_, cell) => {
    const left = (cell % RITUAL_COLUMNS) * ART_CELL;
    const top = Math.floor(cell / RITUAL_COLUMNS) * ART_CELL;
    let colored = 0;
    let count = 0;
    for (let y = 2; y < ART_CELL - 2; y++) {
      for (let x = 2; x < ART_CELL - 2; x++) {
        const at = ((top + y) * GRID_WIDTH + left + x) * 3;
        const [r, g, b] = [picture[at], picture[at + 1], picture[at + 2]];
        const max = Math.max(r, g, b);
        if (max - Math.min(r, g, b) >= 14 || max >= 60) colored += 1;
        count += 1;
      }
    }
    return colored / count >= 0.3;
  });
}

/** Finds and recognizes the items in the grid. */
export function recognizeItems(
  image: Pixels,
  grid: Grid,
  known: readonly ItemArt[],
): FoundItem[] {
  // The place of the grid is only known to about a pixel
  const step = grid.cell * 0.028;
  const pictures = [0, -step, step].flatMap((dy) =>
    [0, -step, step].map((dx) => {
      const area: Rect = {
        x: grid.left + dx,
        y: grid.top + dy,
        width: grid.cell * RITUAL_COLUMNS,
        height: grid.cell * RITUAL_ROWS,
      };
      return downsample(image, area, GRID_WIDTH, GRID_HEIGHT);
    }),
  );
  const occupied = occupiedCells(pictures[0]);
  const isFree = (x: number, y: number, w: number, h: number) => {
    if (x + w > RITUAL_COLUMNS || y + h > RITUAL_ROWS) return false;
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) {
        if (!occupied[row * RITUAL_COLUMNS + col]) return false;
      }
    }
    return true;
  };

  const matches: Array<FoundItem & { score: number }> = [];
  for (let cell = 0; cell < occupied.length; cell++) {
    if (!occupied[cell]) continue;
    const x = cell % RITUAL_COLUMNS;
    const y = Math.floor(cell / RITUAL_COLUMNS);
    const start = (y * GRID_WIDTH + x) * ART_CELL;
    // Items of the same size compete with each other
    const bySize = new Map<string, Array<{ item: ItemArt; score: number }>>();
    for (const item of known) {
      if (!isFree(x, y, item.w, item.h)) continue;
      const size = `${item.w}x${item.h}`;
      if (!bySize.has(size)) bySize.set(size, []);
      bySize
        .get(size)!
        .push({ item, score: likeness(pictures[0], start, item) });
    }
    for (const candidates of bySize.values()) {
      const top = candidates
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)
        .map(({ item }) => ({
          item,
          score: Math.max(...pictures.map((p) => likeness(p, start, item))),
        }))
        .sort((a, b) => b.score - a.score);
      const [best, second] = top;
      if (isSure(best.score, second?.score ?? 0)) {
        const { art, w, h } = best.item;
        matches.push({ x, y, w, h, art, score: best.score });
      }
    }
  }

  // A part of a large item can look a bit like a small one, so weigh by size
  matches.sort((a, b) => b.score * b.w * b.h - a.score * a.w * a.h);
  const found: FoundItem[] = [];
  for (const { x, y, w, h, art } of matches) {
    if (!isFree(x, y, w, h)) continue;
    found.push({ x, y, w, h, art });
    for (let row = y; row < y + h; row++) {
      occupied.fill(
        false,
        row * RITUAL_COLUMNS + x,
        row * RITUAL_COLUMNS + x + w,
      );
    }
  }
  return [...found, ...unknownItems(occupied)];
}

/** Cells that stay are items without a match; adjacent ones count as one. */
function unknownItems(occupied: boolean[]): FoundItem[] {
  const items: FoundItem[] = [];
  for (let cell = 0; cell < occupied.length; cell++) {
    if (!occupied[cell]) continue;
    const box = { x1: RITUAL_COLUMNS, y1: RITUAL_ROWS, x2: 0, y2: 0 };
    const queue = [cell];
    occupied[cell] = false;
    while (queue.length) {
      const at = queue.pop()!;
      const x = at % RITUAL_COLUMNS;
      const y = Math.floor(at / RITUAL_COLUMNS);
      box.x1 = Math.min(box.x1, x);
      box.y1 = Math.min(box.y1, y);
      box.x2 = Math.max(box.x2, x);
      box.y2 = Math.max(box.y2, y);
      for (const [nx, ny] of [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ]) {
        const next = ny * RITUAL_COLUMNS + nx;
        if (nx < 0 || nx >= RITUAL_COLUMNS || !occupied[next]) continue;
        occupied[next] = false;
        queue.push(next);
      }
    }
    items.push({
      x: box.x1,
      y: box.y1,
      w: box.x2 - box.x1 + 1,
      h: box.y2 - box.y1 + 1,
      art: null,
    });
  }
  return items;
}
