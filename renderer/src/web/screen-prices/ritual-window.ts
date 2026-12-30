import type { Pixels } from "./pixels";

export const RITUAL_COLUMNS = 12;
export const RITUAL_ROWS = 10;

export interface Grid {
  left: number;
  top: number;
  cell: number;
}

// Shares of the window height, measured in a 2000 x 1124 window
const CELL = 54.84 / 1124;
const PLACES = [
  { left: 319.6 / 1124, top: 278 / 1124 }, // mouse and keyboard
  { left: 233 / 1124, top: 321.6 / 1124 }, // controller
];
const MAX_SHIFT = 0.014;
const MIN_LINES = 0.4;

/** The game fills at most 2.4 times its height, and centers the picture. */
export function blackBar(window: { width: number; height: number }): number {
  return Math.max(0, (window.width - 2.4 * window.height) / 2);
}

/** The part of the window that holds the grid at each of its places. */
function gridPlaces(window: { width: number; height: number }): Grid[] {
  const { width, height } = window;
  const fromCenter = width / 2 - (8 / 9) * height;
  const fromLeft = blackBar(window);
  const lefts =
    Math.abs(fromCenter - fromLeft) > 2 ? [fromCenter, fromLeft] : [fromLeft];
  return lefts.flatMap((origin) =>
    PLACES.map((place) => ({
      left: origin + place.left * height,
      top: place.top * height,
      cell: CELL * height,
    })),
  );
}

/**
 * Finds the grid of the "Favours" window by the lines between its cells, in a
 * picture of the game without the borders of a window.
 */
export function findRitualGrid(image: Pixels): Grid | null {
  let best: { grid: Grid; score: number } | null = null;
  for (const around of gridPlaces(image)) {
    const shift = Math.ceil(image.height * MAX_SHIFT);
    const x = bestShift(shift, (dx) => lineShare(image, around, dx, "x"));
    const y = bestShift(shift, (dy) => lineShare(image, around, dy, "y"));
    const score = Math.min(x.score, y.score);
    if (score >= MIN_LINES && score > (best?.score ?? 0)) {
      const { cell } = around;
      best = {
        grid: { left: around.left + x.at, top: around.top + y.at, cell },
        score,
      };
    }
  }
  return best?.grid ?? null;
}

function bestShift(max: number, scoreAt: (shift: number) => number) {
  let best = { at: 0, score: 0 };
  for (let at = -max; at <= max; at++) {
    const score = scoreAt(at);
    if (score > best.score) best = { at, score };
  }
  return best;
}

/** Returns which share of the points on the inner lines are on a bright line. */
function lineShare(
  image: Pixels,
  grid: Grid,
  shift: number,
  axis: "x" | "y",
): number {
  const { width, height, data } = image;
  const lines = axis === "x" ? RITUAL_COLUMNS : RITUAL_ROWS;
  const cells = axis === "x" ? RITUAL_ROWS : RITUAL_COLUMNS;
  const origin = (axis === "x" ? grid.left : grid.top) + shift;
  const along = axis === "x" ? grid.top : grid.left;
  const beside = Math.max(3, Math.round(grid.cell * 0.07));
  const level = (across: number, at: number) => {
    const [x, y] = axis === "x" ? [across, at] : [at, across];
    if (x < 0 || y < 0 || x >= width || y >= height) return -1;
    const i = (y * width + x) * 4;
    return data[i] + data[i + 1];
  };

  let points = 0;
  let hits = 0;
  for (let line = 1; line < lines; line++) {
    const across = Math.round(origin + line * grid.cell);
    for (let i = 0; i < cells * 4; i++) {
      // Not at the crossings of two lines
      const at = Math.round(along + ((i + 0.5) / 4) * grid.cell);
      const middle = Math.max(level(across, at), level(across + 1, at));
      points += 1;
      if (
        middle - level(across - beside, at) > 14 &&
        middle - level(across + beside + 1, at) > 14
      ) {
        hits += 1;
      }
    }
  }
  return hits / points;
}
