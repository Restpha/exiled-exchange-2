import {
  GEM_NS_NAMES,
  ITEM_BY_REF,
  ITEM_BY_TRANSLATED,
  ITEMS_ITERATOR,
  ITEM_NS_NAMES,
  UNIQUE_NS_NAMES,
  type BaseType,
} from "@/assets/data";
import { ItemCategory } from "@/parser/meta";
import type { Price } from "./price-source";
import {
  buildRewardIndex,
  findReward,
  parseReward,
  type RewardIndex,
} from "./reward-name";

/** Prices of one or more items, in Divine Orbs. */
export interface PriceRange {
  min: number;
  max: number;
  /** whether the higher price can be far off */
  isUnsure: boolean;
}

/**
 * Returns a price that can be just below a limit, such as "0.98 div". It is
 * never rounded up, or it would look as if it reached the limit.
 */
export function divinesBelow(value: number, locale: string): string | null {
  if (value < 0.1) return null;
  const amount = Math.floor(value * 100) / 100;
  return `${amount.toLocaleString(locale, { maximumFractionDigits: 2 })} div`;
}

export interface PriceQuery {
  ns: string;
  name: string;
  variant?: string;
}

export type PriceOf = (query: PriceQuery) => Price | undefined;

/**
 * Returns the price of an item that is known by its name or art only. A unique
 * can exist with more than one base, and then has the prices of all of them.
 */
export function priceOfVariants(
  variants: readonly BaseType[],
  priceOf: PriceOf,
): PriceRange | null {
  // Runeforged uniques are made by players, no reward is one
  const natural = variants.filter((base) => !base.tags.includes("runeforged"));
  const prices = (natural.length ? natural : variants)
    .map((base) =>
      priceOf({
        ns: base.namespace,
        name: base.refName,
        variant: base.unique?.base,
      }),
    )
    .filter((price) => price !== undefined);
  if (!prices.length) return null;
  const highest = prices.reduce((a, b) => (b.value > a.value ? b : a));
  return {
    min: Math.min(...prices.map((price) => price.value)),
    max: highest.value,
    isUnsure: highest.isUnsure,
  };
}

const TIERS = ["", "Greater ", "Perfect "];

/**
 * Of items with the same art, returns those with this number in the corner:
 * "II" for a Greater orb, and "III" for a Perfect one.
 */
export function variantsOfTier(
  variants: readonly BaseType[],
  tier: number,
): readonly BaseType[] {
  const tierOf = ({ refName }: BaseType) =>
    Math.max(
      1,
      TIERS.findIndex((name) => name && refName.startsWith(name)) + 1,
    );
  if (variants.every((base) => tierOf(base) === 1)) return variants;
  const found = variants.filter((base) => tierOf(base) === tier);
  return found.length ? found : variants;
}

let names: { from: typeof ITEM_NS_NAMES; index: RewardIndex } | null = null;

function rewardIndex(): RewardIndex {
  // The game data is loaded again after a change of language
  if (names?.from !== ITEM_NS_NAMES) {
    names = {
      from: ITEM_NS_NAMES,
      index: buildRewardIndex({
        ITEM: ITEM_NS_NAMES(),
        UNIQUE: UNIQUE_NS_NAMES(),
        GEM: GEM_NS_NAMES(),
      }),
    };
  }
  return names.index;
}

export interface RewardPrice {
  name: string;
  count: number;
  /** of the whole stack, or null without a price */
  price: PriceRange | null;
  /** whether the size of the stack is not known, so this is the price of one */
  isEach: boolean;
  /** whether it is one of many items, so the price can be any of the range */
  isRandom: boolean;
  englishName?: string;
}

const WEAPONS = {
  "bow": [ItemCategory.Bow],
  "crossbow": [ItemCategory.Crossbow],
  "flail": [ItemCategory.Flail],
  "one hand mace": [ItemCategory.OneHandedMace],
  "quarterstaff": [ItemCategory.Warstaff],
  "sceptre": [ItemCategory.Sceptre],
  "spear": [ItemCategory.Spear],
  "staff": [ItemCategory.Staff],
  "talisman": [ItemCategory.Talisman],
  "two hand mace": [ItemCategory.TwoHandedMace],
  "wand": [ItemCategory.Wand],
};
const ARMOUR = {
  "body armour": [ItemCategory.BodyArmour],
  "boots": [ItemCategory.Boots],
  "gloves": [ItemCategory.Gloves],
  "helmet": [ItemCategory.Helmet],
};
const OFFHAND = {
  buckler: [ItemCategory.Buckler],
  focus: [ItemCategory.Focus],
  quiver: [ItemCategory.Quiver],
  shield: [
    ItemCategory.TowerShield,
    ItemCategory.CrestShield,
    ItemCategory.Targe,
  ],
};
const JEWELLERY = {
  amulet: [ItemCategory.Amulet],
  belt: [ItemCategory.Belt],
  ring: [ItemCategory.Ring],
};
const UNIQUE_KINDS: Record<string, readonly ItemCategory[]> = {
  ...WEAPONS,
  ...ARMOUR,
  ...OFFHAND,
  ...JEWELLERY,
  weapon: Object.values(WEAPONS).flat(),
  armour: Object.values({ ...ARMOUR, ...OFFHAND }).flat(),
  jewellery: Object.values(JEWELLERY).flat(),
  charm: [ItemCategory.Charm],
  flask: [ItemCategory.Flask],
  jewel: [ItemCategory.Jewel],
};

/**
 * Returns the prices of all items that a reward such as "Unique Ring" can be.
 * TODO: only knows the words of the English game.
 */
function priceOfRandomUnique(
  name: string,
  priceOf: PriceOf,
): RewardPrice | null {
  const kind = /^unique (.+)$/i.exec(name)?.[1].toLowerCase();
  if (!kind || !Object.hasOwn(UNIQUE_KINDS, kind)) return null;
  const categories = UNIQUE_KINDS[kind];
  const variants = [...ITEMS_ITERATOR('": "UNIQUE"')].filter((item) => {
    const base = item.unique && ITEM_BY_REF("ITEM", item.unique.base)?.[0];
    const category = base?.craftable?.category;
    return category && categories.includes(category as ItemCategory);
  });
  return {
    name,
    count: 1,
    price: variants.length ? priceOfVariants(variants, priceOf) : null,
    isEach: false,
    isRandom: true,
  };
}

/** Returns null for a text that names no item. */
export function priceOfReward(
  line: string,
  priceOf: PriceOf,
): RewardPrice | null {
  const reward = parseReward(line);
  const index = rewardIndex();
  // Some items have their level in the name, and others only in the price list
  const withLevel =
    typeof reward.level === "number"
      ? findReward(index, reward.fullName)
      : null;
  const match = withLevel ?? findReward(index, reward.name);
  if (!match) return priceOfRandomUnique(reward.name, priceOf);
  const variants = ITEM_BY_TRANSLATED(match.ns, match.name);
  if (!variants) return null;

  const isEach = match.ns === "ITEM" && reward.quantity === null;
  const count = match.ns === "ITEM" ? (reward.quantity ?? 1) : 1;
  let price: PriceRange | null = null;
  if (match.ns === "ITEM" && !withLevel && reward.level !== undefined) {
    const one =
      reward.level === null
        ? undefined
        : priceOf({
            ns: "ITEM",
            name: `${variants[0].refName} (Level ${reward.level})`,
          });
    price = one
      ? { min: one.value, max: one.value, isUnsure: one.isUnsure }
      : null;
  } else {
    price = priceOfVariants(variants, priceOf);
  }
  return {
    name: match.name,
    count,
    price: price && {
      ...price,
      min: price.min * count,
      max: price.max * count,
    },
    isEach,
    isRandom: false,
    englishName: variants[0].refName,
  };
}
