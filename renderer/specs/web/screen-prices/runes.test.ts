import { describe, expect, it } from "vitest";
import {
  countRunes,
  findGildedPlaces,
  gildedRunes,
  goldShares,
} from "@/web/screen-prices/gilded-runes";
import type { Pixels } from "@/web/screen-prices/pixels";
import { recipesOf, RUNES } from "@/web/screen-prices/runeshapes";
import { defaultRuneProfile } from "@/web/screen-prices/widget";

const PAPER = [190, 178, 155];
const GOLD = [215, 170, 45];

/** Draws a row at 1440 lines, with a gold frame around some of its runes. */
function drawRow(gilded: number[]): Pixels {
  const image = {
    width: 700,
    height: 70,
    data: new Uint8ClampedArray(700 * 70 * 4),
  };
  const fill = (x0: number, y0: number, w: number, h: number, c: number[]) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        image.data.set([...c, 255], (y * image.width + x) * 4);
      }
    }
  };
  fill(0, 0, image.width, image.height, PAPER);
  for (const place of gilded) {
    const left = 20 + 4 + place * 54;
    fill(left, 2, 51, 50, GOLD);
    fill(left + 3, 5, 45, 44, PAPER);
  }
  return image;
}

describe("recipesOf", () => {
  it("knows the runes of a reward by its name and quantity", () => {
    expect(recipesOf("3x Chaos Orb")).toEqual([
      ["adaptive", "oath", "death", "rebirth", "tempest"],
    ]);
    expect(recipesOf("2x Chaos Orb")).not.toEqual(recipesOf("3x Chaos Orb"));
    expect(recipesOf("5x Random Currency")).toHaveLength(1);
    expect(recipesOf("5% Random Currency")).toHaveLength(1);
  });

  it("tells the levels of a gem apart", () => {
    expect(countRunes(recipesOf("Skill Level 20: Animus Exchange"))).toBe(6);
    expect(countRunes(recipesOf("Skill: Animus Exchange"))).toBe(4);
  });

  it("does not take one level for another", () => {
    expect(recipesOf("1x Thaumaturgic Flux (Level 99)")).toEqual([]);
  });

  it("uses the English name for other languages", () => {
    expect(recipesOf("3x Chaossphäre", "Chaos Orb")).toEqual(
      recipesOf("3x Chaos Orb"),
    );
  });

  it("knows all runes that have a rating", () => {
    expect(RUNES).toEqual(
      expect.arrayContaining(Object.keys(defaultRuneProfile().ratings)),
    );
  });
});

describe("gold frames", () => {
  const row = { x: 20, y: 0, width: 656, height: 60 };

  it.each([[[]], [[2]], [[1, 3]], [[1, 2]], [[0, 5]]])(
    "finds the frames at %j",
    (gilded) => {
      const shares = goldShares(drawRow(gilded), row, 1440);
      expect(findGildedPlaces([{ shares, runes: 6 }])).toEqual(gilded);
    },
  );

  it("lets the rows decide together", () => {
    const yes = goldShares(drawRow([2]), row, 1440);
    const no = goldShares(drawRow([]), row, 1440);
    const rows = [yes, yes, no].map((shares) => ({ shares, runes: 4 }));
    expect(findGildedPlaces(rows)).toEqual([2]);
    // a short row has no rune there
    expect(
      findGildedPlaces([...rows.slice(0, 1), { shares: no, runes: 2 }]),
    ).toEqual([2]);
  });

  it("names the runes, and does not guess", () => {
    const shares = [0, 0.9, 0.9];
    expect(gildedRunes([["a", "b", "c"]], shares, [1, 2])).toEqual(["b", "c"]);
    expect(gildedRunes([["a", "b"]], shares, [1, 2])).toEqual(["b"]);
    const two = [
      ["a", "b", "c"],
      ["a", "b", "d"],
    ];
    expect(gildedRunes(two, shares, [1, 2])).toEqual(["b", "?"]);
    expect(gildedRunes([], [0, 0.9, 0], [1, 2])).toEqual(["?"]);
  });
});
