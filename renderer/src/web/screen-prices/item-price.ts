import {
  GEM_NS_NAMES,
  ITEM_BY_TRANSLATED,
  ITEM_NS_NAMES,
  UNIQUE_NS_NAMES,
  type BaseType,
} from "@/assets/data";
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
}

export type PriceOf = (query: {
  ns: string;
  name: string;
  variant?: string;
}) => number | undefined;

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
  return { min: Math.min(...prices), max: Math.max(...prices) };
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
  if (!match) return null;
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
    price = one === undefined ? null : { min: one, max: one };
  } else {
    price = priceOfVariants(variants, priceOf);
  }
  return {
    name: match.name,
    count,
    price: price && { min: price.min * count, max: price.max * count },
    isEach,
  };
}
