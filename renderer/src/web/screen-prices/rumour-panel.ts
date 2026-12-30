import type { Pixels, Rect } from "./pixels";

/** Sizes are shares of the window height. */
const PAPER_WIDTH = 0.286;
const PAPER_HEIGHT = 0.075;
/** The frame of the panel starts this far next to the paper. */
const BORDER = 0.02;
const MIN_PAPER = 0.72;
const MAX_BORDER = 0.35;
/** Lines can be this far above and below the part that was found. */
const REACH = 0.13;
const TEXT_WIDTH = 0.25;
const LINE_HEIGHT = [0.01, 0.034];
const LINE_GAP = 0.0035;
const PAD = 0.005;

function isPaper(r: number, g: number, b: number): boolean {
  return Math.min(r, g, b) > 110 && r >= b - 4 && r - b < 90;
}

/**
 * Finds the paper of the "Uncharted Waters" panel, which can be anywhere on
 * the Atlas, in a small picture of the window. Returns the middle part of it.
 */
export function findRumourPaper(image: Pixels): Rect | null {
  const { width, height, data } = image;
  const stride = width + 1;
  const sums = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if (isPaper(data[at], data[at + 1], data[at + 2])) row += 1;
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row;
    }
  }
  const share = (x: number, y: number, w: number, h: number) =>
    (sums[(y + h) * stride + x + w] -
      sums[y * stride + x + w] -
      sums[(y + h) * stride + x] +
      sums[y * stride + x]) /
    (w * h);

  const w = Math.round(PAPER_WIDTH * height);
  const h = Math.round(PAPER_HEIGHT * height);
  const border = Math.round(BORDER * height);
  let best: Rect | null = null;
  let bestScore = 0;
  for (let y = 0; y + h <= height; y += 2) {
    for (let x = border; x + w + border <= width; x += 2) {
      const paper = share(x, y, w, h);
      if (paper < MIN_PAPER) continue;
      const beside = Math.max(
        share(x - border, y, border, h),
        share(x + w, y, border, h),
      );
      if (beside <= MAX_BORDER && paper - beside > bestScore) {
        bestScore = paper - beside;
        best = { x, y, width: w, height: h };
      }
    }
  }
  return best;
}

export interface TextLine {
  /** in the picture that it was found in */
  place: Rect;
  image: Pixels;
}

/** Cuts the lines of dark text out of the paper, in the full-size picture. */
export function cutTextLines(
  image: Pixels,
  paper: Rect,
  windowHeight: number,
): TextLine[] {
  const toPixels = (share: number) => Math.round(share * windowHeight);
  const middle = paper.x + paper.width / 2;
  const left = Math.max(0, Math.round(middle - toPixels(TEXT_WIDTH) / 2));
  const right = Math.min(image.width, left + toPixels(TEXT_WIDTH));
  const top = Math.max(0, Math.round(paper.y - toPixels(REACH)));
  const bottom = Math.min(
    image.height,
    Math.round(paper.y + paper.height + toPixels(REACH)),
  );
  const width = right - left;
  if (width <= 0 || bottom <= top) return [];

  const light = (x: number, y: number) => {
    const at = (y * image.width + x) * 4;
    const { data } = image;
    return data[at] * 0.299 + data[at + 1] * 0.587 + data[at + 2] * 0.114;
  };
  /** the columns with ink in a line of pixels, which lie on light paper */
  const inkAt = (y: number) => {
    let ink = 0;
    let paperPixels = 0;
    for (let x = left; x < right; x++) {
      const level = light(x, y);
      if (level < 75) ink += 1;
      if (level > 130) paperPixels += 1;
    }
    return paperPixels > width * 0.45 ? ink : 0;
  };

  const lines: Array<{ start: number; end: number }> = [];
  for (let y = top; y < bottom; y++) {
    if (inkAt(y) < 2) continue;
    const last = lines.at(-1);
    if (last && y - last.end <= toPixels(LINE_GAP)) last.end = y + 1;
    else lines.push({ start: y, end: y + 1 });
  }

  const pad = toPixels(PAD);
  return lines
    .filter(({ start, end }) => {
      const height = (end - start) / windowHeight;
      return height >= LINE_HEIGHT[0] && height <= LINE_HEIGHT[1];
    })
    .map(({ start, end }) => {
      const from = Math.max(0, start - pad);
      const to = Math.min(image.height, end + pad);
      const out: Pixels = {
        width,
        height: to - from,
        data: new Uint8ClampedArray(width * (to - from) * 4),
      };
      for (let y = from; y < to; y++) {
        for (let x = left; x < right; x++) {
          const at = ((y - from) * width + x - left) * 4;
          out.data.fill(light(x, y), at, at + 3);
          out.data[at + 3] = 255;
        }
      }
      return {
        place: { x: left, y: start, width, height: end - start },
        image: out,
      };
    });
}
