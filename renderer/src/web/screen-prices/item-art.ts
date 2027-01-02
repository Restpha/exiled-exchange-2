import { downsample, type Pixels, type Rect } from "./pixels";
import { RITUAL_COLUMNS, RITUAL_ROWS, type Grid } from "./ritual-window";

/** Item art is compared at this many pixels per cell of the inventory. */
export const ART_CELL = 12;

/** The picture of an item in a compact form, ready to be compared. */
export interface ItemArt {
  art: string;
  w: number;
  h: number;
  /** neither an omen nor a unique, which a Ritual sells far more often */
  isGoods?: boolean;
  /** offsets of the pixels that the art covers, from its top left corner */
  offsets: Int32Array;
  /** their colors, 3 per pixel, around 0 and with a length of 1 */
  colors: Float32Array;
  /** the same for its brightness, 1 per pixel, of the pixels to compare then */
  grayOffsets: Int32Array;
  grays: Float32Array;
  /** for each of its cells, whether the art leaves enough of the ground free */
  showsGround: boolean[];
}

export interface FoundItem {
  x: number;
  y: number;
  w: number;
  h: number;
  /**
   * Empty when it looks like no known item. More than one when the game shows
   * the item in gray and only the color would tell which one it is.
   */
  arts: string[];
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
  const covered = new Array<number>(w * h).fill(0);
  const colors: number[] = [];
  for (let i = 0; i < width * h * ART_CELL; i++) {
    const x = i % width;
    const y = Math.floor(i / width);
    const alpha = rgba[i * 4 + 3];
    if (alpha < MIN_ALPHA) continue;
    covered[Math.floor(y / ART_CELL) * w + Math.floor(x / ART_CELL)] += 1;
    if (x < STACK_SIZE_AREA && y < STACK_SIZE_AREA) continue;
    offsets.push(y * GRID_WIDTH + x);
    for (let c = 0; c < 3; c++) {
      colors.push((rgba[i * 4 + c] * alpha) / 255);
    }
  }
  if (offsets.length < 12) return null;

  // The game draws an item darker when it is too expensive, and always over a
  // colored background, so only the differences within the art count
  const grayOffsets: number[] = [];
  const grays: number[] = [];
  offsets.forEach((offset, i) => {
    if (w * h === 1 && isUnderMarker(offset)) return;
    grayOffsets.push(offset);
    grays.push(
      colors[i * 3] * 0.299 +
        colors[i * 3 + 1] * 0.587 +
        colors[i * 3 + 2] * 0.114,
    );
  });
  if (grays.length < 12) return null;
  const normalColors = normalize(colors, 3);
  const normalGrays = normalize(grays, 1);
  if (!normalColors || !normalGrays) return null;
  return {
    art,
    w,
    h,
    offsets: Int32Array.from(offsets),
    colors: normalColors,
    grayOffsets: Int32Array.from(grayOffsets),
    grays: normalGrays,
    showsGround: covered.map((count) => count < ART_CELL ** 2 * 0.8),
  };
}

/** The game can draw a frame and a symbol over a gray item of one cell. */
function isUnderMarker(offset: number): boolean {
  const x = offset % GRID_WIDTH;
  const y = Math.floor(offset / GRID_WIDTH);
  const last = ART_CELL - 1;
  return x === 0 || y === 0 || x === last || y === last || (x > 6 && y > 6);
}

/** Moves every channel around 0, and gives all values together a length of 1. */
function normalize(
  values: number[],
  channels: number,
  minSquare = 1,
): Float32Array | null {
  const mean = new Array<number>(channels).fill(0);
  values.forEach((value, i) => {
    mean[i % channels] += (value * channels) / values.length;
  });
  let square = 0;
  values.forEach((value, i) => (square += (value - mean[i % channels]) ** 2));
  if (square < minSquare) return null;
  const length = Math.sqrt(square);
  return Float32Array.from(
    values,
    (value, i) => (value - mean[i % channels]) / length,
  );
}

interface Likeness {
  /** up to 1, whatever the brightness is */
  score: number;
  isGray: boolean;
}

interface Match extends Likeness {
  item: ItemArt;
}

function likeness(
  picture: Float32Array,
  start: number,
  item: ItemArt,
): Likeness {
  const { offsets, colors, grayOffsets, grays } = item;
  let r = 0;
  let g = 0;
  let b = 0;
  let squares = 0;
  let product = 0;
  let difference = 0;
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
    difference += Math.abs(red - green);
  }
  // The game shows some items without their colors, such as all of them when
  // there is no tribute left
  if (difference < ((r + g) / 2) * 0.06 + offsets.length) {
    return {
      score: grayLikeness(picture, start, grayOffsets, grays),
      isGray: true,
    };
  }
  const variance = squares - (r * r + g * g + b * b) / offsets.length;
  return {
    score: variance > 1 ? product / Math.sqrt(variance) : 0,
    isGray: false,
  };
}

/** The same, without the lines of the picture that are under text. */
function likenessBesideText(
  picture: Float32Array,
  start: number,
  item: ItemArt,
  hasText: readonly boolean[],
): Likeness {
  const isFree = (offset: number) =>
    !hasText[Math.floor((start + offset) / GRID_WIDTH)];
  const { offsets, colors, grayOffsets, grays } = item;
  const freeColors: number[] = [];
  const freeOffsets = offsets.filter((offset, i) => {
    if (!isFree(offset)) return false;
    freeColors.push(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
    return true;
  });
  if (freeOffsets.length === offsets.length) {
    return likeness(picture, start, item);
  }
  const freeGrays = [...grays].filter((_, i) => isFree(grayOffsets[i]));
  const normalColors = normalize(freeColors, 3, 0.05);
  const normalGrays = normalize(freeGrays, 1, 0.05);
  // Too little to tell what it is
  if (
    freeOffsets.length < Math.max(30, offsets.length * 0.4) ||
    !normalColors ||
    !normalGrays
  ) {
    return { score: 0, isGray: false };
  }
  return likeness(picture, start, {
    ...item,
    offsets: freeOffsets,
    colors: normalColors,
    grayOffsets: grayOffsets.filter(isFree),
    grays: normalGrays,
  });
}

function grayLikeness(
  picture: Float32Array,
  start: number,
  offsets: Int32Array,
  grays: Float32Array,
): number {
  let sum = 0;
  let squares = 0;
  let product = 0;
  for (let i = 0; i < offsets.length; i++) {
    const at = (start + offsets[i]) * 3;
    // Without the blue, which is mostly that of the background
    const gray = (picture[at] + picture[at + 1]) / 2;
    sum += gray;
    squares += gray * gray;
    product += gray * grays[i];
  }
  const variance = squares - (sum * sum) / offsets.length;
  return variance > 1 ? product / Math.sqrt(variance) : 0;
}

const MIN_HIDDEN = 0.8;
const MIN_GRAY = 0.85;
const GRAY_MARGIN = 0.06;
const MAX_LOOKALIKES = 6;

/** Whether the best match is good enough, and clearly better than the next. */
function isSure({ item, score, isGray }: Match, second: number): boolean {
  const lead = score - second;
  // There is more to compare in a large item
  const isSmall = item.w * item.h <= 2;
  return (
    (score >= 0.9 && lead >= (isGray ? GRAY_MARGIN : 0.02)) ||
    (score >= 0.8 && lead >= 0.06) ||
    (score >= (isSmall ? 0.7 : 0.62) && lead >= 0.15)
  );
}

/** A small item with a lower score can be a part of a large one. */
const MIN_SURE_PART = 0.85;

/** Shares of the pixels of a cell. */
interface Cell {
  /** not the dark gray of an empty cell */
  filled: number;
  /** the blue or red ground that the game draws under every item */
  ground: number;
  /** as bright as only the mouse cursor and the brightest items are */
  bright: number;
}

/** An empty cell is dark gray, and one with an item has a blue or red ground. */
function readCells(picture: Float32Array): Cell[] {
  return Array.from({ length: RITUAL_COLUMNS * RITUAL_ROWS }, (_, cell) => {
    const left = (cell % RITUAL_COLUMNS) * ART_CELL;
    const top = Math.floor(cell / RITUAL_COLUMNS) * ART_CELL;
    let filled = 0;
    let ground = 0;
    let bright = 0;
    let count = 0;
    for (let y = 2; y < ART_CELL - 2; y++) {
      for (let x = 2; x < ART_CELL - 2; x++) {
        const at = ((top + y) * GRID_WIDTH + left + x) * 3;
        const [r, g, b] = [picture[at], picture[at + 1], picture[at + 2]];
        const max = Math.max(r, g, b);
        if (max - Math.min(r, g, b) >= 14 || max >= 60) filled += 1;
        if (max >= 170) bright += 1;
        if (max <= 100 && max === (b > r ? b : r)) {
          if (max - Math.max(g, Math.min(r, b)) >= 14) ground += 1;
        }
        count += 1;
      }
    }
    return {
      filled: filled / count,
      ground: ground / count,
      bright: bright / count,
    };
  });
}

/**
 * Finds the cells with something in them, but not those where that is only the
 * mouse cursor: it is bright, small, and has no ground around it. Its lower
 * right end is darker, and can be in the next cells.
 */
function occupiedCells(
  picture: Float32Array,
  hasText: readonly boolean[],
): boolean[] {
  const cells = readCells(picture);
  const isBare = ({ filled, ground }: Cell) => filled < 0.5 && ground < 0.1;
  const isCursor = cells.map((cell) => isBare(cell) && cell.bright >= 0.02);
  return cells.map((cell, i) => {
    const x = i % RITUAL_COLUMNS;
    const isBesideCursor =
      (x > 0 && (isCursor[i - 1] || isCursor[i - RITUAL_COLUMNS - 1])) ||
      isCursor[i - RITUAL_COLUMNS];
    if (isCursor[i] || (isBesideCursor && isBare(cell))) return false;
    const top = Math.floor(i / RITUAL_COLUMNS) * ART_CELL;
    const isText = hasText.slice(top, top + ART_CELL).includes(true);
    if (isText && cell.filled < 0.65 && cell.ground < 0.1) return false;
    return cell.filled >= 0.08;
  });
}

const MIN_TEXT_WIDTH = ART_CELL;

/**
 * Tells for each line of the picture whether the chat of the game is over it.
 * It shows in the empty cells, where nothing else but the cursor is bright, and
 * the cursor is narrower.
 */
function linesWithText(picture: Float32Array): boolean[] {
  const cells = readCells(picture);
  const lines = Array.from({ length: GRID_HEIGHT }, (_, y) => {
    const inCell = y % ART_CELL;
    if (inCell < 2 || inCell >= ART_CELL - 2) return false; // the grid
    const row = Math.floor(y / ART_CELL) * RITUAL_COLUMNS;
    let first = -1;
    let last = -1;
    let count = 0;
    for (let x = 0; x < GRID_WIDTH; x++) {
      const { filled, ground } = cells[row + Math.floor(x / ART_CELL)];
      const inColumn = x % ART_CELL;
      if (filled >= 0.65 || ground >= 0.1) continue; // an item
      if (inColumn === 0 || inColumn === ART_CELL - 1) continue;
      const at = (y * GRID_WIDTH + x) * 3;
      if (Math.max(picture[at], picture[at + 1], picture[at + 2]) < 75)
        continue;
      if (first < 0) first = x;
      last = x;
      count += 1;
    }
    return count >= MIN_TEXT_WIDTH / 2 && last - first >= MIN_TEXT_WIDTH;
  });
  // The ends of the letters are too thin to see
  return lines.map((_, y) =>
    lines.slice(Math.max(0, y - 2), y + 3).includes(true),
  );
}

function cellsOf(x: number, y: number, { w, h }: ItemArt): number[] {
  return Array.from(
    { length: w * h },
    (_, i) => (y + Math.floor(i / w)) * RITUAL_COLUMNS + x + (i % w),
  );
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
  const hasText = linesWithText(pictures[0]);
  const isUnderText = (y: number, h: number) =>
    hasText.slice(y * ART_CELL, (y + h) * ART_CELL).includes(true);
  const occupied = occupiedCells(pictures[0], hasText);
  const taken = occupied.map(() => false);
  /**
   * Counts the cells of an item there with a colored ground. A dark item can
   * hide the ground, but not where its art is thin: then it returns 0.
   */
  const cellsWithGround = (x: number, y: number, item: ItemArt) => {
    const { w, h, showsGround } = item;
    if (x + w > RITUAL_COLUMNS || y + h > RITUAL_ROWS) return 0;
    let count = 0;
    for (let i = 0; i < w * h; i++) {
      const cell = (y + Math.floor(i / w)) * RITUAL_COLUMNS + x + (i % w);
      if (taken[cell] || (!occupied[cell] && showsGround[i])) return 0;
      if (occupied[cell]) count += 1;
    }
    return count;
  };

  const matches: Array<{
    x: number;
    y: number;
    item: ItemArt;
    arts: string[];
    score: number;
  }> = [];
  for (let cell = 0; cell < occupied.length; cell++) {
    const x = cell % RITUAL_COLUMNS;
    const y = Math.floor(cell / RITUAL_COLUMNS);
    const start = (y * GRID_WIDTH + x) * ART_CELL;
    const compare = (picture: Float32Array, item: ItemArt) =>
      isUnderText(y, item.h)
        ? likenessBesideText(picture, start, item, hasText)
        : likeness(picture, start, item);
    // Items of the same size compete with each other
    const bySize = new Map<string, Array<{ item: ItemArt; score: number }>>();
    for (const item of known) {
      if (!cellsWithGround(x, y, item)) continue;
      const size = `${item.w}x${item.h}`;
      if (!bySize.has(size)) bySize.set(size, []);
      bySize.get(size)!.push({ item, score: compare(pictures[0], item).score });
    }
    for (const candidates of bySize.values()) {
      const bestOf = (group: typeof candidates) =>
        group
          .sort((a, b) => b.score - a.score)
          .slice(0, MAX_LOOKALIKES + 2)
          .map(({ item }) => ({
            item,
            ...pictures
              .map((p) => compare(p, item))
              .reduce((a, b) => (b.score > a.score ? b : a)),
          }))
          .sort((a, b) => b.score - a.score);
      const usual = bestOf(candidates.filter(({ item }) => !item.isGoods));
      const goods = bestOf(candidates.filter(({ item }) => item.isGoods));
      // Goods that look a bit like an omen or a unique cast no doubt on it
      const isUsual =
        usual.length > 0 && (!goods.length || usual[0].score >= goods[0].score);
      const top = isUsual
        ? usual
        : [...usual, ...goods].sort((a, b) => b.score - a.score);
      const [best, second] = top;
      const { item, score } = best;
      if (score < MIN_HIDDEN && cellsWithGround(x, y, item) < item.w * item.h)
        continue;
      if (isSure(best, second?.score ?? 0)) {
        matches.push({ x, y, item, arts: [item.art], score });
      } else if (best.isGray && score >= MIN_GRAY) {
        const arts = top
          .filter((other) => other.score > score - GRAY_MARGIN)
          .map((other) => other.item.art);
        if (arts.length <= MAX_LOOKALIKES) {
          matches.push({ x, y, item, arts, score });
        }
      }
    }
  }

  // A part of a large item can look a bit like a small one, so weigh by size
  const weight = ({ item, score }: (typeof matches)[number]) =>
    score * item.w * item.h;
  matches.sort((a, b) => weight(b) - weight(a));
  const found: FoundItem[] = [];
  const parts: Array<{ item: FoundItem; cell: number }> = [];
  for (const { x, y, item, arts, score } of matches) {
    if (!cellsWithGround(x, y, item)) continue;
    const match = { x, y, w: item.w, h: item.h, arts };
    found.push(match);
    if (item.w * item.h === 1 && score < MIN_SURE_PART) {
      parts.push({ item: match, cell: y * RITUAL_COLUMNS + x });
    }
    for (const cell of cellsOf(x, y, item)) {
      taken[cell] = true;
      occupied[cell] = false;
    }
  }
  // No price is better than that of an omen on the end of an unknown weapon
  for (const { item, cell } of parts) {
    if (!occupied[cell - RITUAL_COLUMNS] && !occupied[cell + RITUAL_COLUMNS])
      continue;
    found.splice(found.indexOf(item), 1);
    occupied[cell] = true;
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
      arts: [],
    });
  }
  return items;
}
