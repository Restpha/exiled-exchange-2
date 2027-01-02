import fs from "fs";
import path from "path";
import { gunzipSync } from "zlib";
import { describe, expect, it } from "vitest";
import type { BaseType } from "@/assets/data";
import { readArtFile } from "@/web/screen-prices/art-library";
import { recognizeItems } from "@/web/screen-prices/item-art";
import { variantsOfTier } from "@/web/screen-prices/item-price";
import type { Pixels } from "@/web/screen-prices/pixels";
import { cutStackSize, readTier } from "@/web/screen-prices/stack-size";

const CELL = 54.89;
const ORIGIN = { x: 1.5, y: 1.78 };
const ART = "2DItems/Currency/";

/** 3x2 cells of an inventory in the real game, in 2000x1125. */
function loadPicture(): Pixels {
  const file = path.join(__dirname, "fixtures/currency.rgb.gz");
  const rgb = gunzipSync(fs.readFileSync(file));
  const [width, height] = [168, 114];
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let i = 0; i < width * height; i++) {
    data.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
  }
  return { width, height, data };
}

const corner = (x: number, y: number) => ({
  x: ORIGIN.x + x * CELL,
  y: ORIGIN.y + y * CELL,
});

describe("currency in the real game", () => {
  const image = loadPicture();

  it("is recognized", () => {
    const file = path.join(process.cwd(), "public/data/item-art.dat");
    const art = readArtFile(new Uint8Array(gunzipSync(fs.readFileSync(file))));
    const grid = { left: ORIGIN.x, top: ORIGIN.y, cell: CELL };
    const found = recognizeItems(image, grid, art)
      .filter(({ x, y }) => x < 3 && y < 2)
      .sort((a, b) => a.y - b.y || a.x - b.x);
    expect(found.map(({ arts }) => arts)).toEqual([
      [`${ART}CurrencyUpgradeToRare`],
      [`${ART}CurrencyWeaponQuality`],
      [`${ART}CurrencyAddModToRare`],
      [`${ART}CurrencyRerollRare`],
      [`${ART}CurrencyVaal`],
      [`${ART}Expedition2/ExpeditionLogbook5`],
    ]);
  });

  it("has a tier in the corner", () => {
    const tiers = [0, 1].map((y) =>
      [0, 1, 2].map((x) => readTier(image, corner(x, y), CELL)),
    );
    expect(tiers).toEqual([
      [1, 1, 2],
      [2, 1, 1],
    ]);
  });

  it("has the size of the stack cut out, without the art behind it", () => {
    const cut = cutStackSize(image, corner(1, 1), CELL)!;
    let right = 0;
    for (let i = 0; i < cut.width * cut.height; i++) {
      if (cut.data[i * 4] < 128) right = Math.max(right, i % cut.width);
    }
    expect(right).toBeGreaterThan(0);
    expect(right).toBeLessThan(CELL * 0.4);
  });
});

it("finds no stack size in an empty cell", () => {
  const data = new Uint8ClampedArray(60 * 60 * 4).fill(10);
  const image = { width: 60, height: 60, data };
  expect(cutStackSize(image, { x: 0, y: 0 }, 55)).toBeNull();
  expect(readTier(image, { x: 0, y: 0 }, 55)).toBe(1);
});

it("variantsOfTier", () => {
  const bases = (...names: string[]) =>
    names.map((refName) => ({ refName }) as BaseType);
  const orbs = bases("Chaos Orb", "Greater Chaos Orb", "Perfect Chaos Orb");
  expect(variantsOfTier(orbs, 1)).toEqual([orbs[0]]);
  expect(variantsOfTier(orbs, 2)).toEqual([orbs[1]]);
  expect(variantsOfTier(orbs, 3)).toEqual([orbs[2]]);
  // No such name: the number belongs to something else
  const others = bases("Vaal Orb", "Other Orb");
  expect(variantsOfTier(others, 3)).toEqual(others);
  const single = bases("Greater Jeweller's Orb");
  expect(variantsOfTier(single, 1)).toEqual(single);
});
