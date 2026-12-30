import { describe, expect, it } from "vitest";
import type { Pixels } from "@/web/screen-prices/pixels";
import {
  cutTextLines,
  findRumourPaper,
} from "@/web/screen-prices/rumour-panel";
import { findRumour, RUMOURS } from "@/web/screen-prices/rumours";
import { TakenRunes } from "@/web/screen-prices/taken-runes";
import { resetKeyFor } from "@/web/screen-prices/widget";
import en from "../../../public/data/en/app_i18n.json";
import fr from "../../../public/data/fr/app_i18n.json";

describe("findRumour", () => {
  it("finds each of the 20 rumours, and never two", () => {
    expect(RUMOURS).toHaveLength(20);
    for (const rumour of RUMOURS) {
      expect(findRumour(`${rumour.text}...`)).toBe(rumour);
    }
  });

  it.each([
    ["Unknown ving...", "unknown_ruins"],
    ["10s dry at least...", "its_dry_at_least"],
    ["War, but visky...", "warm_but_risky"],
    ["Endless lif fs...", "endless_cliffs"],
  ])("forgives the misread letters of %s", (line, id) => {
    expect(findRumour(line)?.id).toBe(id);
  });

  it.each(["Use a logbook to chart the area", "Island Rumours", ""])(
    "ignores %s",
    (line) => {
      expect(findRumour(line)).toBeNull();
    },
  );

  it("has a text for each of them", () => {
    for (const { id } of RUMOURS) {
      expect(en.screen_prices).toHaveProperty(`rumour_${id}`);
      expect(fr.screen_prices).toHaveProperty(`rumour_${id}`);
    }
  });
});

describe("the panel", () => {
  function draw(hasPanel: boolean): Pixels {
    const image = {
      width: 1280,
      height: 720,
      data: new Uint8ClampedArray(1280 * 720 * 4),
    };
    const fill = (
      x0: number,
      y0: number,
      w: number,
      h: number,
      c: number[],
    ) => {
      for (let y = y0; y < y0 + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
          image.data.set([...c, 255], (y * image.width + x) * 4);
        }
      }
    };
    fill(0, 0, 1280, 720, [30, 60, 70]);
    if (!hasPanel) return image;
    fill(700, 300, 206, 116, [225, 220, 205]);
    for (const y of [345, 370, 395]) {
      for (let x = 760; x < 840; x += 8) fill(x, y, 3, 14, [20, 20, 20]);
    }
    return image;
  }

  it("is found anywhere, with its lines", () => {
    const image = draw(true);
    const paper = findRumourPaper(image)!;
    expect(Math.abs(paper.x - 700)).toBeLessThan(6);
    const lines = cutTextLines(image, paper, 720);
    expect(lines.map(({ place }) => place.y)).toEqual([345, 370, 395]);
  });

  it("is not found without it", () => {
    expect(findRumourPaper(draw(false))).toBeNull();
  });
});

describe("TakenRunes", () => {
  const first = ["3x Chaos Orb", "2x Chaos Orb", "1x Swift Alloy"];
  const second = ["2x Divine Orb", "1x Regal Orb"];

  it("knows the runes from other lists", () => {
    const taken = new TakenRunes();
    taken.take(7, first, ["oath", "death"], 0);
    expect(taken.get(7, 1, second)).toEqual(["oath", "death"]);
    expect(taken.get(7, 1, first)).toEqual([]);
    taken.take(7, second, ["death", "opulent"], 2);
    expect(taken.get(7, 3)).toEqual(["oath", "death", "opulent"]);
  });

  it("replaces the choice from the same list, also when it is scrolled", () => {
    const taken = new TakenRunes();
    taken.take(7, first, ["oath"], 0);
    taken.take(7, [...first.slice(1), "1x Chaos Orb"], ["bond"], 1);
    expect(taken.get(7, 2)).toEqual(["bond"]);
  });

  it("keeps the maps apart", () => {
    const taken = new TakenRunes();
    taken.take(7, first, ["oath"], 0);
    expect(taken.get(8, 1)).toEqual([]);
    expect(taken.get(7, 2)).toEqual(["oath"]);
    taken.clear();
    expect(taken.get(7, 3)).toEqual([]);
  });

  it("forgets after a while when the map is not known", () => {
    const taken = new TakenRunes();
    taken.take(0, first, ["oath"], 0);
    expect(taken.get(0, 60_000)).toEqual(["oath"]);
    expect(taken.get(0, 60 * 60_000)).toEqual([]);
  });

  it("keeps them from one Remnant to the next, not until the next map", () => {
    const taken = new TakenRunes();
    taken.take(0, first, ["oath"], 0);
    expect(taken.get(0, 3 * 60_000)).toEqual(["oath"]);
    expect(taken.get(0, 8 * 60_000)).toEqual([]);
  });
});

describe("resetKeyFor", () => {
  it.each([
    ["F7", "Shift + F7"],
    ["Ctrl + F7", null],
    [null, null],
  ])("goes with the key %s", (key, resetKey) => {
    expect(resetKeyFor(key)).toBe(resetKey);
  });
});
