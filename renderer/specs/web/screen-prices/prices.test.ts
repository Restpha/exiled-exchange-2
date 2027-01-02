import { beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { clientArea } from "@/web/screen-prices/capture";
import {
  divinesBelow,
  priceOfReward,
  type PriceOf,
} from "@/web/screen-prices/item-price";
import {
  combinePrices,
  readScoutPrices,
  scoutPriceOf,
} from "@/web/screen-prices/price-source";
import { defaultTiers, tierColor } from "@/web/screen-prices/widget";

it("divinesBelow never rounds up to the limit", () => {
  expect(divinesBelow(0.9855, "en")).toBe("0.98 div");
  expect(divinesBelow(0.999, "fr")).toBe("0,99 div");
  expect(divinesBelow(3.2, "en")).toBe("3.2 div");
  expect(divinesBelow(0.05, "en")).toBeNull();
});

describe("priceOfReward", () => {
  const prices: Record<string, number> = {
    "Gemcutter's Prism": 0.5,
    "Uncut Skill Gem (Level 19)": 2,
  };
  const priceOf: PriceOf = ({ name }) =>
    prices[name] ? { value: prices[name], isUnsure: false } : undefined;

  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("gives the price of the whole stack", () => {
    expect(priceOfReward("3x Gemcutter’s Prism", priceOf)).toEqual({
      name: "Gemcutter's Prism",
      count: 3,
      price: { min: 1.5, max: 1.5, isUnsure: false },
      isEach: false,
      isRandom: false,
      englishName: "Gemcutter's Prism",
    });
  });

  it("gives the prices of all items that a unique can be", () => {
    const uniques: Record<string, number> = {
      "Andvarius": 0.1,
      "Ventor's Gamble": 30,
      "Headhunter": 90, // a belt
    };
    const uniquePrice: PriceOf = ({ ns, name }) =>
      ns === "UNIQUE" && uniques[name]
        ? { value: uniques[name], isUnsure: name === "Andvarius" }
        : undefined;
    expect(priceOfReward("Unique Ring", uniquePrice)).toEqual({
      name: "Unique Ring",
      count: 1,
      price: { min: 0.1, max: 30, isUnsure: false },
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

  it("ignores the border of the panel, read as a bracket", () => {
    for (const end of ["|", "(", "[", "{", "[]"]) {
      expect(
        priceOfReward(`3x Gemcutter’s Prism ${end}`, priceOf)?.price?.max,
      ).toBe(1.5);
    }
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

describe("combinePrices", () => {
  const omen = { primaryValue: 40, volumePrimaryValue: 6000 };

  it("takes poe.ninja first, and poe2scout for what it does not have", () => {
    expect(combinePrices("both", omen, 45)?.value).toBe(40);
    expect(combinePrices("both", null, 45)?.value).toBe(45);
    expect(combinePrices("poe.ninja", null, 45)).toBeUndefined();
    expect(combinePrices("poe2scout", omen, 45)?.value).toBe(45);
    expect(combinePrices("poe2scout", omen, undefined)).toBeUndefined();
  });

  it("is not sure about a price without sales or offers", () => {
    const isUnsure = (ninja: Parameters<typeof combinePrices>[1]) =>
      combinePrices("both", ninja, ninja?.primaryValue)?.isUnsure;
    expect(isUnsure(omen)).toBe(false);
    expect(isUnsure({ ...omen, volumePrimaryValue: 6 })).toBe(true);
    expect(isUnsure({ primaryValue: 5, listingCount: 4 })).toBe(true);
    expect(isUnsure({ primaryValue: 5, listingCount: 400 })).toBe(false);
    expect(isUnsure({ primaryValue: 5 })).toBe(false);
  });

  it("is not sure when the two do not agree", () => {
    expect(combinePrices("both", omen, 70)?.isUnsure).toBe(false);
    expect(combinePrices("both", omen, 10)?.isUnsure).toBe(true);
    expect(combinePrices("poe.ninja", omen, 10)?.isUnsure).toBe(false);
  });
});

it("reads the prices of poe2scout in Divine Orbs", () => {
  const item = (Text: string, CurrentPrice: number) => {
    return { Text, CurrentPrice, Name: null, Type: null };
  };
  const prices = readScoutPrices([
    item("Divine Orb", 300),
    item("Omen of Light", 600),
    item("Omen of the Hunt", 0),
    {
      Text: "Headhunter Heavy Belt",
      Name: "Headhunter",
      Type: "Heavy Belt",
      CurrentPrice: 90000,
    },
  ]);
  const priceOf = (ns: string, name: string, variant?: string) =>
    scoutPriceOf(prices, { ns, name, variant });
  expect(priceOf("ITEM", "Omen of Light")).toBe(2);
  expect(priceOf("ITEM", "Omen of the Hunt")).toBeUndefined();
  expect(priceOf("UNIQUE", "Headhunter", "Heavy Belt")).toBe(300);
  expect(readScoutPrices([item("Omen of Light", 600)]).size).toBe(0);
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
