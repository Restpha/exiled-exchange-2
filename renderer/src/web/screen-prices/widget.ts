import type { Widget } from "@/web/overlay/widgets";

export interface PriceTier {
  /** in Divine Orbs */
  min: number;
  color: string;
}

export const PRICE_SOURCES = ["both", "poe.ninja", "poe2scout"] as const;
/** With "both", poe2scout fills in and checks what poe.ninja has. */
export type PriceSource = (typeof PRICE_SOURCES)[number];

export interface ScreenPricesWidget extends Widget {
  expeditionKey: string | null;
  ritualKey: string | null;
  tiers: PriceTier[];
  priceSource: PriceSource;
}

export const EXPEDITION_TARGET = "screen-prices:expedition";
export const RITUAL_TARGET = "screen-prices:ritual";

export function defaultTiers(): PriceTier[] {
  return [
    { min: 1, color: "#facc15" },
    { min: 5, color: "#22c55e" },
    { min: 10, color: "#67e8f9" },
  ];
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
