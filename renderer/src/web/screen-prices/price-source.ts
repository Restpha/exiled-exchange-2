import { Host } from "@/web/background/IPC";
import type { PriceQuery } from "./item-price";
import type { PriceSource } from "./widget";

/** In Divine Orbs. */
export interface Price {
  value: number;
  /** hardly anyone sells it, or the two sources do not agree at all */
  isUnsure: boolean;
}

/** What poe.ninja has about an item. */
export interface NinjaPrice {
  primaryValue: number;
  /** traded on the Currency Exchange, in Divine Orbs */
  volumePrimaryValue?: number;
  /** on the trade site */
  listingCount?: number;
}

const MIN_TRADED = 20;
const MIN_LISTED = 10;
const MAX_RATIO = 2;

function isRare(price: NinjaPrice): boolean {
  const { primaryValue, volumePrimaryValue, listingCount } = price;
  if (volumePrimaryValue !== undefined) {
    return volumePrimaryValue / primaryValue < MIN_TRADED;
  }
  return listingCount !== undefined && listingCount < MIN_LISTED;
}

export function combinePrices(
  source: PriceSource,
  ninja: NinjaPrice | null,
  scout: number | undefined,
): Price | undefined {
  if (source === "poe2scout" || !ninja) {
    if (source === "poe.ninja" || scout === undefined) return undefined;
    return { value: scout, isUnsure: false };
  }
  const value = ninja.primaryValue;
  // Both sites look at the same market, so they can agree on a price that
  // nobody pays
  if (isRare(ninja)) return { value, isUnsure: true };
  if (source === "poe.ninja" || scout === undefined) {
    return { value, isUnsure: false };
  }
  const ratio = Math.max(value, scout) / Math.min(value, scout);
  return { value, isUnsure: ratio > MAX_RATIO };
}

/** An entry of `/{realm}/Leagues/{league}/Items` */
interface ScoutItem {
  Text: string;
  /** of a unique */
  Name: string | null;
  /** the base of a unique */
  Type: string | null;
  /** in the currency of the league, and 0 when it is not known */
  CurrentPrice: number;
}

export type ScoutPrices = Map<string, number>;

/** Returns the prices in Divine Orbs. */
export function readScoutPrices(items: ScoutItem[]): ScoutPrices {
  const divine = items.find((item) => item.Text === "Divine Orb")?.CurrentPrice;
  const prices: ScoutPrices = new Map();
  if (!divine) return prices;
  for (const { Text, Name, Type, CurrentPrice } of items) {
    if (!(CurrentPrice > 0)) continue;
    const key = Name ? `${Name}|${Type ?? ""}` : Text;
    prices.set(key, CurrentPrice / divine);
  }
  return prices;
}

export function scoutPriceOf(
  prices: ScoutPrices,
  { ns, name, variant }: PriceQuery,
): number | undefined {
  return prices.get(ns === "UNIQUE" ? `${name}|${variant ?? ""}` : name);
}

const UPDATE_MS = 31 * 60 * 1000;
const RETRY_MS = 4 * 60 * 1000;
const NONE: ScoutPrices = new Map();

let loaded = { league: "", expires: 0, prices: Promise.resolve(NONE) };

/** Without an answer there are no prices, and never an error. */
export async function loadScoutPrices(league: string): Promise<ScoutPrices> {
  if (loaded.league !== league || performance.now() > loaded.expires) {
    const entry = {
      league,
      expires: performance.now() + UPDATE_MS,
      prices: download(league).catch((e: unknown) => {
        console.warn(e);
        entry.expires = performance.now() + RETRY_MS;
        return NONE;
      }),
    };
    loaded = entry;
  }
  return await loaded.prices;
}

async function download(league: string): Promise<ScoutPrices> {
  const response = await Host.proxy(
    `api.poe2scout.com/poe2/Leagues/${encodeURIComponent(league)}/Items`,
    { signal: AbortSignal.timeout(20_000) },
  );
  if (!response.ok) throw new Error(`poe2scout: ${response.status}`);
  return readScoutPrices(await response.json());
}
