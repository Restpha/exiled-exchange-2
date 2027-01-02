import { describe, expect, it } from "vitest";
import { findPaperStrips } from "@/web/screen-prices/expedition-panel";
import type { Pixels } from "@/web/screen-prices/pixels";

const LEFT = 34;
const WIDTH = 328; // 0.456 of 720 lines
const FRAME = 20;

/**
 * Draws a list at 720 lines. The dark frame of the first rune, and the border
 * of the book, are as far apart as the two ends of a row.
 */
function drawList(): Pixels {
  const image = {
    width: 480,
    height: 300,
    data: new Uint8ClampedArray(480 * 300 * 4),
  };
  const fill = (x0: number, y0: number, w: number, h: number, c: number) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        image.data.set([c, c, c, 255], (y * image.width + x) * 4);
      }
    }
  };
  fill(0, 0, image.width, image.height, 20);
  fill(15, 0, LEFT + FRAME + WIDTH - 15, image.height, 110);
  for (let y = 40; y < 200; y += 32) {
    fill(LEFT, y, WIDTH, 27, 190);
    fill(LEFT + WIDTH, y, FRAME, 27, 150); // the border of the book
    fill(LEFT + FRAME - 3, y + 2, 2, 23, 40); // the frame of the first rune
  }
  return image;
}

describe("findPaperStrips", () => {
  it("does not take the frame of the first rune for the end of a row", () => {
    const strips = findPaperStrips(drawList(), 720);
    expect(strips).toHaveLength(5);
    for (const { row } of strips) {
      expect(Math.abs(row.x - LEFT)).toBeLessThanOrEqual(2);
    }
  });
});
