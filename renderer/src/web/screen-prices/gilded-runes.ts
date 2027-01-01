import type { Pixels, Rect } from "./pixels";

/** Sizes are shares of the window height, as in the rest of the panel. */
const FIRST_FRAME = 0.0026;
const PITCH = 0.0375;
const FRAME_WIDTH = 0.0342;
const TOLERANCE = 0.0045;
const LINE_WIDTH = 0.0015;
const PLATE_HEIGHT = 0.031;
const RUNES_WIDTH = 0.44;
/** How much more yellow gold is than the paper of the row. */
const GOLD = 36;
const MIN_SHARE = 0.15;
const MAX_RUNES = 10;

/**
 * A rune in a gold frame also counts for all later Remnants. Returns, for each
 * place of a row, which share of the sides of such a frame is there.
 */
export function goldShares(
  image: Pixels,
  row: Rect,
  windowHeight: number,
): number[] {
  const { width, height, data } = image;
  const toPixels = (share: number) => share * windowHeight;
  const plate = toPixels(PLATE_HEIGHT);
  const top = Math.max(0, Math.round(row.y));
  const bottom = Math.min(height, Math.round(row.y + plate * 1.1));
  const from = Math.max(0, Math.floor(row.x - toPixels(0.01)));
  const to = Math.min(width, Math.ceil(row.x + toPixels(RUNES_WIDTH)));
  const cols = to - from;
  if (bottom <= top || cols <= 0) return new Array<number>(MAX_RUNES).fill(0);

  const yellow = new Float32Array(cols * (bottom - top));
  for (let y = top; y < bottom; y++) {
    for (let x = from; x < to; x++) {
      const at = (y * width + x) * 4;
      yellow[(y - top) * cols + x - from] =
        (data[at] + data[at + 1]) / 2 - data[at + 2];
    }
  }
  const paper = Float32Array.from(yellow).sort()[yellow.length >> 1];

  /** the share of a column that is gold */
  const shares = new Float64Array(cols);
  for (let x = from; x < to; x++) {
    let gold = 0;
    for (let y = top; y < bottom; y++) {
      const at = (y * width + x) * 4;
      const [r, g, b] = [data[at], data[at + 1], data[at + 2]];
      const isGold =
        yellow[(y - top) * cols + x - from] > paper + GOLD &&
        r > 95 &&
        r >= g &&
        g - b > (r - b) * 0.55; // purple and brown have less green
      if (isGold) gold += 1;
    }
    shares[x - from] = gold / (bottom - top);
  }

  const line = Math.max(1, Math.round(toPixels(LINE_WIDTH)));
  const sideAt = (x: number) => {
    let best = 0;
    for (let i = Math.round(x) - line; i <= Math.round(x) + line; i++) {
      best = Math.max(best, shares[i - from] ?? 0);
    }
    return best;
  };
  const reach = toPixels(TOLERANCE);
  return Array.from({ length: MAX_RUNES }, (_, i) => {
    const left = row.x + toPixels(FIRST_FRAME + i * PITCH);
    let best = 0;
    // The right side of one frame is close to the left side of the next one,
    // so both sides have to be as far apart as those of a frame
    for (let shift = -reach; shift <= reach; shift++) {
      const x = left + shift;
      best = Math.max(
        best,
        Math.min(sideAt(x), sideAt(x + toPixels(FRAME_WIDTH))),
      );
    }
    return best;
  });
}

export function hasGold(shares: number[]): boolean {
  return shares.some((share) => share >= MIN_SHARE);
}

/** Returns how many runes a reward has, or null if its recipes differ. */
export function countRunes(recipes: string[][]): number | null {
  const counts = new Set(recipes.map((runes) => runes.length));
  return counts.size === 1 ? [...counts][0] : null;
}

/** Returns the names of the runes in a gold frame, or "?" for an unknown one. */
export function gildedRunes(
  recipes: string[][],
  shares: number[],
  gilded: number[],
): string[] {
  const hasFrame = (place: number) => shares[place] >= MIN_SHARE;
  return gilded.flatMap((place) => {
    const names = new Set(recipes.map((runes) => runes[place]));
    if (names.size === 1) return [...names].filter(Boolean);
    return hasFrame(place) ? ["?"] : [];
  });
}

/**
 * Returns the places with a gold frame. They are the same in all rows of a
 * list, so the rows decide together. `runes` is null if it is not known.
 */
export function findGildedPlaces(
  rows: ReadonlyArray<{ shares: number[]; runes: number | null }>,
): number[] {
  const places = Array.from({ length: MAX_RUNES }, (_, place) => place);
  return places.filter((place) => {
    const shares = rows
      .filter(({ shares, runes }) =>
        runes === null ? shares[place] >= MIN_SHARE : runes > place,
      )
      .map((row) => row.shares[place]);
    const sum = shares.reduce((a, b) => a + b, 0);
    return shares.length > 0 && sum / shares.length >= MIN_SHARE;
  });
}
