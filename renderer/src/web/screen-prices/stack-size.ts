import type { Pixels, Rect } from "./pixels";

/** The darkest channel: only the white text is bright in all of them. */
function whiteness(image: Pixels, area: Rect) {
  const left = Math.round(area.x);
  const top = Math.round(area.y);
  const width = Math.round(area.width);
  const height = Math.round(area.height);
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (left + x < 0 || left + x >= image.width) continue;
      if (top + y < 0 || top + y >= image.height) continue;
      const at = ((top + y) * image.width + left + x) * 4;
      data[y * width + x] = Math.min(
        image.data[at],
        image.data[at + 1],
        image.data[at + 2],
      );
    }
  }
  return { width, height, data };
}

/** The game darkens the text together with an item that is too expensive. */
function textLevel(data: Float32Array, cell: number): number {
  const sorted = data.slice().sort();
  const rank = Math.max(4, Math.floor(cell * cell * 0.002));
  return sorted[Math.max(0, sorted.length - rank)];
}

const MIN_LEVEL = 50;
const PADDING = 6;

/**
 * Cuts out the size of a stack, in the top left corner of its first cell, as
 * black text on white. The art behind it is left out by the shape of its parts.
 */
export function cutStackSize(
  image: Pixels,
  { x, y }: { x: number; y: number },
  cell: number,
): Pixels | null {
  const { width, height, data } = whiteness(image, {
    x: x + cell * 0.02,
    y: y + cell * 0.02,
    width: cell * 0.58,
    height: cell * 0.31,
  });
  const level = textLevel(data, cell);
  if (level < MIN_LEVEL) return null;

  const digits = findParts(data, width, height, level * 0.65)
    .filter((part) => {
      const w = (part.right - part.left) / cell;
      const h = (part.bottom - part.top) / cell;
      return h >= 0.13 && h <= 0.26 && w <= 0.2 && part.top <= cell * 0.13;
    })
    .sort((a, b) => a.left - b.left);
  const isText = new Uint8Array(width * height);
  let end: number | null = null;
  for (const part of digits) {
    const gap = end === null ? part.left - cell * 0.12 : part.left - end;
    if (gap > cell * 0.08) break;
    end = part.right;
    for (const at of part.pixels) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const px = (at % width) + dx;
          const py = Math.floor(at / width) + dy;
          if (px < 0 || py < 0 || px >= width || py >= height) continue;
          isText[py * width + px] = 1;
        }
      }
    }
  }
  if (end === null) return null;

  const out: Pixels = {
    width: width + 2 * PADDING,
    height: height + 2 * PADDING,
    data: new Uint8ClampedArray(
      (width + 2 * PADDING) * (height + 2 * PADDING) * 4,
    ).fill(255),
  };
  for (let i = 0; i < data.length; i++) {
    if (!isText[i]) continue;
    const ink = Math.min(1, Math.max(0, (data[i] / level - 0.4) / 0.6));
    const at =
      ((Math.floor(i / width) + PADDING) * out.width + (i % width) + PADDING) *
      4;
    out.data.fill(255 * (1 - ink), at, at + 3);
  }
  return out;
}

interface Part {
  left: number;
  top: number;
  right: number;
  bottom: number;
  pixels: number[];
}

/** Finds the groups of adjacent pixels that are brighter than `min`. */
function findParts(
  data: Float32Array,
  width: number,
  height: number,
  min: number,
): Part[] {
  const seen = new Uint8Array(data.length);
  const parts: Part[] = [];
  for (let first = 0; first < data.length; first++) {
    if (seen[first] || data[first] <= min) continue;
    seen[first] = 1;
    const pixels = [first];
    const part = { left: width, top: height, right: 0, bottom: 0, pixels };
    // It grows while the loop goes on
    for (const at of pixels) {
      const x = at % width;
      const y = Math.floor(at / width);
      part.left = Math.min(part.left, x);
      part.top = Math.min(part.top, y);
      part.right = Math.max(part.right, x + 1);
      part.bottom = Math.max(part.bottom, y + 1);
      for (let ny = Math.max(0, y - 1); ny <= y + 1 && ny < height; ny++) {
        for (let nx = Math.max(0, x - 1); nx <= x + 1 && nx < width; nx++) {
          const next = ny * width + nx;
          if (seen[next] || data[next] <= min) continue;
          seen[next] = 1;
          pixels.push(next);
        }
      }
    }
    parts.push(part);
  }
  return parts;
}

/**
 * Greater and Perfect orbs look like the normal ones, but have "II" or "III" in
 * the bottom right corner. Returns the number of these lines, or 1.
 */
export function readTier(
  image: Pixels,
  { x, y }: { x: number; y: number },
  cell: number,
): number {
  const size = whiteness(image, {
    x: x + cell * 0.02,
    y: y + cell * 0.02,
    width: cell * 0.58,
    height: cell * 0.31,
  });
  const level = textLevel(size.data, cell);
  if (level < MIN_LEVEL) return 1;
  const { width, height, data } = whiteness(image, {
    x: x + cell * 0.55,
    y: y + cell * 0.73,
    width: cell * 0.42,
    height: cell * 0.11,
  });
  let lines = 0;
  let isInLine = false;
  for (let column = 0; column < width; column++) {
    let sum = 0;
    for (let row = 0; row < height; row++) sum += data[row * width + column];
    const isBright = sum / height >= level * 0.7;
    if (isBright && !isInLine) lines += 1;
    isInLine = isBright;
  }
  return Math.min(3, Math.max(1, lines));
}
