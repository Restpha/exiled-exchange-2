import type { Widget } from "@/web/overlay/widgets";

export interface PriceTier {
  /** in Divine Orbs */
  min: number;
  color: string;
}

export const PRICE_SOURCES = ["both", "poe.ninja", "poe2scout"] as const;
/** With "both", poe2scout fills in and checks what poe.ninja has. */
export type PriceSource = (typeof PRICE_SOURCES)[number];

export const RUNE_RATINGS = ["neutral", "great", "good", "bad"] as const;
export type RuneRating = (typeof RUNE_RATINGS)[number];

/** What a character thinks of the runes. Those without a rating are neutral. */
export interface RuneProfile {
  name: string;
  ratings: Record<string, RuneRating | undefined>;
}

export interface ScreenPricesWidget extends Widget {
  expeditionKey: string | null;
  ritualKey: string | null;
  tiers: PriceTier[];
  priceSource: PriceSource;
  showRunes: boolean;
  runeProfiles: RuneProfile[];
  /** which of them is in use */
  runeProfile: number;
  /** forgets the runes that were taken */
  resetRunesKey: string | null;
  /** whether the key above was matched with a changed expeditionKey */
  isResetKeyMatched: boolean;
  /** those that differ from the ratings in `rumours.ts` */
  rumourRatings: Record<string, RuneRating | undefined>;
}

export const EXPEDITION_TARGET = "screen-prices:expedition";
export const RITUAL_TARGET = "screen-prices:ritual";
export const RESET_RUNES_TARGET = "screen-prices:reset-runes";

/** "Shift" and the key for the Expedition, unless that has "Shift" and such. */
export function resetKeyFor(expeditionKey: string | null): string | null {
  if (!expeditionKey || expeditionKey.includes("+")) return null;
  return `Shift + ${expeditionKey}`;
}

export function defaultTiers(): PriceTier[] {
  return [
    { min: 1, color: "#facc15" },
    { min: 5, color: "#22c55e" },
    { min: 10, color: "#67e8f9" },
  ];
}

/** The runes which the Expedition guide of fubgun puts above the others. */
export function defaultRuneProfile(): RuneProfile {
  return {
    name: "Fubgun",
    ratings: {
      opulent: "great",
      power: "good",
      death: "good",
      bond: "good",
      time: "good",
      oath: "good",
      rebirth: "good",
    },
  };
}

export function rateRune(
  { runeProfiles, runeProfile }: ScreenPricesWidget,
  rune: string,
): RuneRating {
  return runeProfiles[runeProfile]?.ratings[rune] ?? "neutral";
}

/** Returns the color of the highest tier that the value reaches. */
export function tierColor(
  tiers: readonly PriceTier[],
  value: number,
): string | null {
  let best: PriceTier | null = null;
  for (const tier of tiers) {
    if (value >= tier.min && (!best || tier.min > best.min)) best = tier;
  }
  return best?.color ?? null;
}
