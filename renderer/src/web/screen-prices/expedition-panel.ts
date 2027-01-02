import { toGray, type Pixels, type Rect } from "./pixels";

/** The panel scales with the window height, so its sizes are shares of it. */
const ROW_WIDTH = 0.456;
const ROW_HEIGHT = [0.026, 0.078];
/** A row that is higher has the name of the reward below the runes. */
const NAME_HEIGHT = 0.048;
/** Where the paper starts, between the darkest and the brightest line near it. */
const PAPER_LEVEL = 0.42;
const DARKEST_PAPER = 70;
const MIN_EDGE = 12;
/** What is dark left of a row, in pixels of the picture for the search. */
const OUTSIDE_WIDTH = 10;
/** The space between the runes and the name of a reward is wider than this. */
const MIN_NAME_GAP = 0.0125;
/** A name is wider than this, and the dark edge of a row is not. */
const MIN_NAME_WIDTH = 0.03;

/** The part of the window that can show the panel, as shares of its height. */
export const PANEL_SEARCH = { width: 0.72, height: 0.85 };
/** Rows are searched in a picture of a window this high. */
export const SEARCH_WINDOW_HEIGHT = 720;

/** The part of a row that can hold the name, and the row that it is in. */
export interface PaperStrip extends Rect {
  row: Rect;
}

/**
 * Finds the paper strips of the "Runeshape Combinations" list that can hold
 * the name of a reward, from top to bottom.
 */
export function findPaperStrips(
  image: Pixels,
  windowHeight: number,
): PaperStrip[] {
  const { width, height } = image;
  const gray = toGray(image);
  const rowWidth = Math.round(ROW_WIDTH * windowHeight);

  const stride = width + 1;
  const sums = new Float64Array(stride * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      sums[y * stride + x + 1] = sums[y * stride + x] + gray[y * width + x];
    }
  }

  // The runes, and the letters, darken only some of the four parts of a row
  const levelsAt = (left: number) => {
    const levels = new Float64Array(height);
    const part = Math.floor(rowWidth / 4);
    for (let y = 0; y < height; y++) {
      for (let i = 0; i < 4; i++) {
        const at = y * stride + left + i * part;
        levels[y] = Math.max(levels[y], (sums[at + part] - sums[at]) / part);
      }
    }
    return levels;
  };

  let best: PaperStrip[] = [];
  let bestScore = 0;
  for (let left = 3; left + rowWidth + 3 <= width; left += 2) {
    let score = 0;
    const rows = brightRows(levelsAt(left), windowHeight).filter((row) => {
      const edge = edgeContrast(gray, width, left, left + rowWidth, row);
      if (edge < MIN_EDGE) return false;
      score += (row.end - row.start) * Math.min(edge, 80);
      return true;
    });
    if (score > bestScore) {
      bestScore = score;
      best = rows.map(({ start, end }) => {
        const isHigh = end - start > NAME_HEIGHT * windowHeight;
        const y = isHigh ? Math.round((start + end) / 2) : start;
        const row = { x: left, y: start, width: rowWidth, height: end - start };
        return { ...row, y, height: end - y, row };
      });
    }
  }
  return best;
}

interface Row {
  start: number;
  end: number;
}

/** Rows are not equally bright, so each line is compared with those near it. */
function brightRows(levels: Float64Array, windowHeight: number): Row[] {
  const [minHeight, maxHeight] = ROW_HEIGHT.map(
    (share) => share * windowHeight,
  );
  const near = Math.round(NAME_HEIGHT * windowHeight);
  const rows: Row[] = [];
  let start = -1;
  for (let y = 0; y <= levels.length; y++) {
    let isPaper = false;
    if (y < levels.length && levels[y] >= DARKEST_PAPER) {
      let min = levels[y];
      let max = levels[y];
      const last = Math.min(levels.length - 1, y + near);
      for (let i = Math.max(0, y - near); i <= last; i++) {
        if (levels[i] < min) min = levels[i];
        if (levels[i] > max) max = levels[i];
      }
      isPaper = levels[y] >= min + (max - min) * PAPER_LEVEL;
    }
    if (isPaper && start === -1) start = y;
    if (!isPaper && start !== -1) {
      if (y - start >= minHeight && y - start <= maxHeight) {
        rows.push({ start, end: y });
      }
      start = -1;
    }
  }
  return rows;
}

/**
 * Returns how much brighter a row is than what is left and right of it. The
 * frame of the first rune is a dark line as well, but with paper left of it.
 */
function edgeContrast(
  gray: Uint8Array,
  width: number,
  left: number,
  right: number,
  { start, end }: Row,
): number {
  let atLeft = 0;
  let atRight = 0;
  const from = Math.max(0, left - OUTSIDE_WIDTH);
  const outside = left - 2 - from;
  for (let y = start; y < end; y++) {
    const line = y * width;
    let sum = 0;
    for (let x = from; x < left - 2; x++) sum += gray[line + x];
    const near = gray[line + left - 3];
    atLeft += gray[line + left + 2] - Math.max(near, sum / outside);
    atRight += gray[line + right - 3] - gray[line + right + 2];
  }
  return Math.min(atLeft, atRight) / (end - start);
}

/**
 * Cuts the name of the reward, which is aligned to the right, out of a strip
 * and makes it black on white. Returns null for a strip without text.
 */
export function cutRewardName(
  image: Pixels,
  strip: Rect,
  windowHeight: number,
): Pixels | null {
  const insetX = Math.round(windowHeight * 0.005);
  const insetY = Math.round(windowHeight * 0.004);
  const left = Math.max(0, Math.round(strip.x) + insetX);
  const right = Math.min(
    image.width,
    Math.round(strip.x + strip.width) - insetX,
  );
  const top = Math.max(0, Math.round(strip.y) + insetY);
  const bottom = Math.min(
    image.height,
    Math.round(strip.y + strip.height) - insetY,
  );
  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0) return null;

  const gray = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = ((top + y) * image.width + left + x) * 4;
      gray[y * width + x] =
        image.data[at] * 0.299 +
        image.data[at + 1] * 0.587 +
        image.data[at + 2] * 0.114;
    }
  }
  const paper = Uint8Array.from(gray).sort()[Math.floor(gray.length * 0.6)];
  const ink = paper * 0.5;

  const minGap = MIN_NAME_GAP * windowHeight;
  const minWidth = MIN_NAME_WIDTH * windowHeight;
  let first = -1;
  let last = -1;
  for (let x = width - 1; x >= 0; x--) {
    let dark = 0;
    for (let y = 0; y < height; y++) {
      if (gray[y * width + x] < ink) dark += 1;
    }
    if (dark < 2) {
      if (first !== -1 && first - x > minGap) {
        if (last - first >= minWidth) break;
        first = last = -1;
      }
      continue;
    }
    if (last === -1) last = x;
    first = x;
  }
  if (first === -1 || last - first < minWidth) return null;

  const pad = Math.round(windowHeight * 0.008);
  const from = Math.max(0, first - pad);
  const to = Math.min(width, last + 1 + pad);
  const out: Pixels = {
    width: to - from,
    height,
    data: new Uint8ClampedArray((to - from) * height * 4),
  };
  for (let y = 0; y < height; y++) {
    for (let x = from; x < to; x++) {
      const level = ((gray[y * width + x] - paper * 0.2) / (paper * 0.6)) * 255;
      const at = (y * out.width + x - from) * 4;
      out.data[at] = out.data[at + 1] = out.data[at + 2] = level;
      out.data[at + 3] = 255;
    }
  }
  return out;
}
