import fs from "fs";
import path from "path";
import { gunzipSync } from "zlib";
import { beforeAll, describe, expect, it } from "vitest";
import type { BaseType } from "@/assets/data";
import {
  artPath,
  readArtFile,
  ritualItems,
} from "@/web/screen-prices/art-library";
import {
  ART_CELL,
  recognizeItems,
  type ItemArt,
} from "@/web/screen-prices/item-art";
import type { Pixels } from "@/web/screen-prices/pixels";
import {
  findRitualGrid,
  RITUAL_COLUMNS,
  RITUAL_ROWS,
  type Grid,
} from "@/web/screen-prices/ritual-window";

const OMEN = "2DItems/Currency/Omens/VoodooOmens2Purple";

let file: Uint8Array;
let art: ItemArt[];

beforeAll(() => {
  file = new Uint8Array(
    gunzipSync(
      fs.readFileSync(
        path.resolve(__dirname, "../../../public/data/item-art.dat"),
      ),
    ),
  );
  art = readArtFile(file);
});

/** Returns the picture of an item as it is in the file, and its size. */
function rawArt(name: string) {
  let at = 4 + new DataView(file.buffer, file.byteOffset).getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(file.subarray(4, at)));
  for (const item of list as Array<{ art: string; w: number; h: number }>) {
    const size = item.w * item.h * ART_CELL * ART_CELL * 4;
    if (item.art === name)
      return { ...item, rgba: file.subarray(at, at + size) };
    at += size;
  }
  throw new Error(`No art for ${name}`);
}

/** Draws a game window, with the lines and the items of the Ritual window. */
function drawWindow(
  width: number,
  height: number,
  items: Array<{
    art: string;
    x: number;
    y: number;
    dark?: boolean;
    gray?: boolean;
  }>,
): { image: Pixels; grid: Grid } {
  const image: Pixels = {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4).fill(12),
  };
  const put = (x: number, y: number, color: number[]) => {
    color.forEach((value, c) => (image.data[(y * width + x) * 4 + c] = value));
  };
  const cell = (54.84 / 1124) * height;
  const grid = {
    left:
      Math.round(width / 2 - (8 / 9) * height + (319.6 / 1124) * height) + 3,
    top: Math.round((278 / 1124) * height) - 2,
    cell,
  };
  for (const item of items) {
    const { w, h, rgba } = rawArt(item.art);
    const light = item.dark ? 0.35 : item.gray ? 0.6 : 1;
    for (let y = 0; y < Math.floor(h * cell); y++) {
      for (let x = 0; x < Math.floor(w * cell); x++) {
        const from =
          (Math.floor((y / cell) * ART_CELL) * w * ART_CELL +
            Math.floor((x / cell) * ART_CELL)) *
          4;
        const alpha = rgba[from + 3] / 255;
        const ground = item.dark ? [45, 5, 5] : [5, 5, 45];
        put(
          Math.round(grid.left + item.x * cell) + x,
          Math.round(grid.top + item.y * cell) + y,
          ground.map((g, c) => {
            const color = item.gray
              ? rgba[from] * 0.299 +
                rgba[from + 1] * 0.587 +
                rgba[from + 2] * 0.114
              : rgba[from + c];
            return g * (1 - alpha) + color * alpha * light;
          }),
        );
      }
    }
  }
  const line = [70, 58, 40];
  for (let i = 0; i <= RITUAL_COLUMNS; i++) {
    for (let y = 0; y < RITUAL_ROWS * cell; y++) {
      put(Math.round(grid.left + i * cell), Math.round(grid.top + y), line);
    }
  }
  for (let i = 0; i <= RITUAL_ROWS; i++) {
    for (let x = 0; x < RITUAL_COLUMNS * cell; x++) {
      put(Math.round(grid.left + x), Math.round(grid.top + i * cell), line);
    }
  }
  return { image, grid };
}

/** Draws the cursor of the game as it is in a window of 1440 lines. */
function drawCursor(image: Pixels, left: number, top: number) {
  for (let y = 0; y < 30; y++) {
    for (let x = 0; x <= Math.min(y, 23); x++) {
      let color = [235, 228, 230];
      if (x > y * 0.55) color = [112, 104, 114];
      if (y > 24 && x > 8) color = [48, 52, 30];
      image.data.set(color, ((top + y) * image.width + left + x) * 4);
    }
  }
}

const LETTERS = ["#.#", "###", "#.#", "#.#", "#.."]; // such as "h" and "n"

/** Draws lines of text of the size that the chat has, over the grid. */
function drawChat(image: Pixels, grid: Grid, lines: number[], length = 24) {
  const dot = grid.cell / 20;
  for (const line of lines) {
    for (let y = 0; y < 6 * dot; y++) {
      for (let x = 0; x < length * 4 * dot; x++) {
        const row = Math.floor(y / dot);
        const column = Math.floor(x / dot);
        if (LETTERS[row]?.[column % 4] !== "#") continue;
        const left = Math.round(grid.left + x);
        const top = Math.round(grid.top + line * grid.cell + y);
        image.data.set([235, 235, 235], (top * image.width + left) * 4);
      }
    }
  }
}

describe("Ritual window", () => {
  const spear =
    "2DItems/Weapons/OneHandWeapons/OneHandSpears/Uniques/ArmsLength";

  it.each([
    [1920, 1080],
    [2560, 1440],
  ])("reads the items under the chat at %i x %i", (width, height) => {
    const { image, grid } = drawWindow(width, height, [
      { art: spear, x: 0, y: 5, dark: true },
      { art: OMEN, x: 1, y: 5 },
    ]);
    drawChat(image, grid, [8.3, 8.65, 9.4]);
    const items = recognizeItems(image, findRitualGrid(image)!, art);
    expect(items).toHaveLength(2);
    expect(items).toEqual(
      expect.arrayContaining([
        { x: 0, y: 5, w: 1, h: 4, arts: [spear] },
        { x: 1, y: 5, w: 1, h: 1, arts: [OMEN] },
      ]),
    );
  });

  it("does not take the end of an unknown weapon for an omen", () => {
    const { image } = drawWindow(2560, 1440, [{ art: spear, x: 0, y: 5 }]);
    const others = art.filter((item) => item.art !== spear);
    const items = recognizeItems(image, findRitualGrid(image)!, others);
    expect(items).toEqual([{ x: 0, y: 5, w: 1, h: 4, arts: [] }]);
  });

  it.each([
    [1920, 1080],
    [2560, 1440],
    [3440, 1440],
  ])("finds the grid and the items at %i x %i", (width, height) => {
    const large = art.find((item) => item.w === 2 && item.h === 4)!.art;
    const { image, grid } = drawWindow(width, height, [
      { art: OMEN, x: 0, y: 0 },
      { art: large, x: 1, y: 0 },
      { art: OMEN, x: 11, y: 9, dark: true },
    ]);

    const found = findRitualGrid(image)!;
    expect(Math.abs(found.left - grid.left)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(found.top - grid.top)).toBeLessThanOrEqual(1.5);

    const items = recognizeItems(image, found, art);
    expect(items).toHaveLength(3);
    expect(items).toEqual(
      expect.arrayContaining([
        { x: 0, y: 0, w: 1, h: 1, arts: [OMEN] },
        { x: 1, y: 0, w: 2, h: 4, arts: [large] },
        { x: 11, y: 9, w: 1, h: 1, arts: [OMEN] },
      ]),
    );
  });

  it("finds items that the game shows in gray", () => {
    const omens = "2DItems/Currency/Omens/";
    const armour = art.find((item) => item.art.endsWith("/KaomsHeart"))!.art;
    const { image } = drawWindow(1920, 1080, [
      { art: armour, x: 0, y: 0, gray: true },
      { art: `${omens}OmenGambleNoGoldCost`, x: 4, y: 0, gray: true },
      { art: `${omens}VoodooOmens3Red`, x: 6, y: 0, gray: true },
    ]);
    const items = recognizeItems(image, findRitualGrid(image)!, art);
    expect(items).toHaveLength(3);
    const at = (x: number) => items.find((item) => item.x === x)!;
    expect(at(0)).toMatchObject({ w: 2, h: 3, arts: [armour] });
    expect(at(4).arts).toEqual([`${omens}OmenGambleNoGoldCost`]);
    // These two have the same shape, and only another color
    expect([...at(6).arts].sort()).toEqual([
      `${omens}VoodooOmens3Purple`,
      `${omens}VoodooOmens3Red`,
    ]);
  });

  it("does not name an item without known art", () => {
    const { image } = drawWindow(1920, 1080, [{ art: OMEN, x: 4, y: 2 }]);
    const others = art.filter((item) => item.art !== OMEN);
    expect(recognizeItems(image, findRitualGrid(image)!, others)).toEqual([
      { x: 4, y: 2, w: 1, h: 1, arts: [] },
    ]);
  });

  it.each([
    [2560, 1440, 0.4, 0.3],
    [2560, 1440, 0.85, 0.6],
    [2560, 1440, 0.8, 0.85],
    [1920, 1080, 0.3, 0.3],
  ])(
    "ignores the mouse cursor over empty cells at %i x %i, %f, %f",
    (...at) => {
      const [width, height, atX, atY] = at;
      const { image, grid } = drawWindow(width, height, [
        { art: OMEN, x: 4, y: 2 },
      ]);
      drawCursor(
        image,
        Math.round(grid.left + (10 + atX) * grid.cell),
        Math.round(grid.top + (3 + atY) * grid.cell),
      );
      const others = art.filter((item) => item.art !== OMEN);
      const found = findRitualGrid(image)!;
      expect(recognizeItems(image, found, art)).toEqual([
        { x: 4, y: 2, w: 1, h: 1, arts: [OMEN] },
      ]);
      expect(recognizeItems(image, found, others)).toEqual([
        { x: 4, y: 2, w: 1, h: 1, arts: [] },
      ]);
    },
  );

  it("finds no grid in another picture", () => {
    const data = new Uint8ClampedArray(1920 * 1080 * 4).map(
      (_, i) => (i * 7919) % 251,
    );
    expect(findRitualGrid({ width: 1920, height: 1080, data })).toBeNull();
  });
});

it("uses the art of the unique, not that of its base", () => {
  const ring = { namespace: "UNIQUE", w: 1, h: 1, tags: [], icon: "" };
  const items = ritualItems([
    {
      ...ring,
      refName: "Whisper of the Brotherhood",
      unique: { base: "Sapphire Ring" },
    },
    { ...ring, refName: "Grand Spectrum", unique: { base: "Ruby" } },
  ] as unknown as BaseType[]);
  const paths = [...items.keys()];
  expect(paths).toEqual([
    "2DItems/Rings/Uniques/WhisperOfTheBrotherhood",
    "2DItems/Jewels/Uniques/GrandSpectrum_Ruby",
  ]);
  for (const path of paths) expect(rawArt(path)).toBeTruthy();
});

it("artPath", () => {
  const encoded = btoa(JSON.stringify([25, 14, { f: OMEN, scale: 1 }]));
  expect(
    artPath(`https://web.poecdn.com/gen/image/${encoded}/abc/Omen.png`),
  ).toBe(OMEN);
  expect(artPath("%NOT_FOUND%")).toBeNull();
});
