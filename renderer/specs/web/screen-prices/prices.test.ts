import { beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { clientArea } from "@/web/screen-prices/capture";
import { priceOfReward, type PriceOf } from "@/web/screen-prices/item-price";
import { defaultTiers, tierColor } from "@/web/screen-prices/widget";

describe("priceOfReward", () => {
  const prices: Record<string, number> = {
    "Gemcutter's Prism": 0.5,
    "Uncut Skill Gem (Level 19)": 2,
  };
  const priceOf: PriceOf = ({ name }) => prices[name];

  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("gives the price of the whole stack", () => {
    expect(priceOfReward("3x Gemcutter’s Prism", priceOf)).toEqual({
      name: "Gemcutter's Prism",
      count: 3,
      price: { min: 1.5, max: 1.5 },
      isEach: false,
      isRandom: false,
    });
  });

  it("gives the prices of all items that a unique can be", () => {
    const uniques: Record<string, number> = {
      "Andvarius": 0.1,
      "Ventor's Gamble": 30,
      "Headhunter": 90, // a belt
    };
    const uniquePrice: PriceOf = ({ ns, name }) =>
      ns === "UNIQUE" ? uniques[name] : undefined;
    expect(priceOfReward("Unique Ring", uniquePrice)).toEqual({
      name: "Unique Ring",
      count: 1,
      price: { min: 0.1, max: 30 },
      isEach: false,
      isRandom: true,
    });
    expect(priceOfReward("1x Unique Jewellery", uniquePrice)?.price?.max).toBe(
      90,
    );
    expect(priceOfReward("Unique Thing", uniquePrice)).toBeNull();
  });

  it("tells when it is the price of one", () => {
    expect(priceOfReward("Gemcutter’s Prism", priceOf)).toMatchObject({
      price: { max: 0.5 },
      isEach: true,
    });
  });

  it("has no price for an uncut gem without a level", () => {
    expect(
      priceOfReward("Uncut Skill Gem (Level 19)", priceOf)?.price?.max,
    ).toBe(2);
    expect(priceOfReward("Uncut Skill Gem", priceOf)?.price).toBeNull();
  });

  it("returns null for a text that names no item", () => {
    expect(priceOfReward("Runeshape Combinations", priceOf)).toBeNull();
  });
});

it("tierColor", () => {
  const tiers = defaultTiers();
  const [yellow, green, blue] = tiers.map((tier) => tier.color);
  expect(tierColor(tiers, 0.99)).toBeNull();
  expect(tierColor(tiers, 1)).toBe(yellow);
  expect(tierColor(tiers, 7)).toBe(green);
  expect(tierColor(tiers, 200)).toBe(blue);
  expect(tierColor(tiers.reverse(), 200)).toBe(blue);
});

it("clientArea", () => {
  const overlay = { width: 1600, height: 900 };
  expect(clientArea(overlay, overlay)).toEqual({ x: 0, y: 0, ...overlay });
  // a window with borders of 8 pixels and a title bar
  expect(clientArea({ width: 1616, height: 939 }, overlay)).toEqual({
    x: 8,
    y: 31,
    ...overlay,
  });
});
