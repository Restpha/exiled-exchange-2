import { distance } from "fastest-levenshtein";
import type { PriceQuery } from "./item-price";
import type { RuneRating } from "./widget";

export interface Rumour {
  id: string;
  /** as the English game writes it, without the dots behind it */
  text: string;
  rating: RuneRating;
  /** the valuable things that only this island has, or its boss drops */
  drops: PriceQuery[];
}

const gems = (...names: string[]): PriceQuery[] =>
  names.map((name) => ({ ns: "GEM", name }));

/**
 * All rumours of patch 1.0. The names and what the bosses drop come from
 * poe2db, and the ratings from several guides and the prices of 2026-12-30.
 */
export const RUMOURS: Rumour[] = [
  {
    id: "fallen_stars",
    text: "Fallen stars",
    rating: "great",
    drops: [{ ns: "ITEM", name: "Perfect Flux" }],
  },
  {
    id: "stardrinker",
    text: "Stardrinker",
    rating: "great",
    drops: [{ ns: "UNIQUE", name: "Runeseeker's Call", variant: "Runic Fork" }],
  },
  {
    id: "origin_of_the_fall",
    text: "Origin of the fall",
    rating: "great",
    drops: gems("Uhtred's Exodus", "Uhtred's Augury", "Uhtred's Omen"),
  },
  {
    id: "crazed_chieftain",
    text: "Crazed Chieftain",
    rating: "great",
    drops: gems("Rakiata's Flow"),
  },
  {
    id: "end_of_the_circle",
    text: "End of the circle",
    rating: "good",
    drops: gems("Vorana's Siege"),
  },
  { id: "unknown_ruins", text: "Unknown ruins", rating: "good", drops: [] },
  { id: "cold_as_ice", text: "Cold as ice", rating: "good", drops: [] },
  { id: "sulphite", text: "Sulphite!", rating: "good", drops: [] },
  { id: "endless_cliffs", text: "Endless cliffs", rating: "good", drops: [] },
  {
    id: "nothin_to_drink",
    text: "Nothin' to drink",
    rating: "good",
    drops: [],
  },
  {
    id: "the_last_to_fall",
    text: "The last to fall",
    rating: "neutral",
    drops: gems("Medved's Felling"),
  },
  { id: "a_good_fellow", text: "A good fellow", rating: "neutral", drops: [] },
  {
    id: "reflective_waters",
    text: "Reflective waters",
    rating: "neutral",
    drops: [],
  },
  {
    id: "all_that_glitters",
    text: "All that glitters",
    rating: "neutral",
    drops: [],
  },
  {
    id: "somethin_fishy",
    text: "Somethin' fishy",
    rating: "neutral",
    drops: [],
  },
  {
    id: "bleak_and_awful",
    text: "Bleak and awful",
    rating: "neutral",
    drops: [],
  },
  {
    id: "wild_roaming_free",
    text: "Wild roaming free",
    rating: "neutral",
    drops: [],
  },
  {
    id: "warm_but_risky",
    text: "Warm but risky",
    rating: "neutral",
    drops: [],
  },
  {
    id: "its_dry_at_least",
    text: "It's dry at least",
    rating: "bad",
    drops: [],
  },
  { id: "almost_paradise", text: "Almost paradise", rating: "bad", drops: [] },
];

/** The right one reaches at least 0.75, and any other one at most 0.4. */
const MIN_LIKENESS = 0.6;

function toKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z]/g, "");
}

/** Finds the rumour that a line names. Its handwriting is often misread. */
export function findRumour(line: string): Rumour | null {
  const key = toKey(line);
  for (const rumour of RUMOURS) {
    const other = toKey(rumour.text);
    const length = Math.max(key.length, other.length);
    if (1 - distance(key, other) / length >= MIN_LIKENESS) return rumour;
  }
  return null;
}
