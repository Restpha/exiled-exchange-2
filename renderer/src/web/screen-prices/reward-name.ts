import { distance } from "fastest-levenshtein";

export type RewardNamespace = "ITEM" | "UNIQUE" | "GEM";

export interface RewardText {
  /** null when the text has no readable quantity */
  quantity: number | null;
  name: string;
  /** the name with what is in brackets behind it, such as "(Level 16)" */
  fullName: string;
  /** null when the text has a level that is not readable */
  level: number | null | undefined;
}

export interface RewardMatch {
  ns: RewardNamespace;
  name: string;
}

export interface RewardIndex {
  byKey: Map<string, RewardMatch | null>;
  words: Set<string>;
}

const DIGITS = "0-9IilOo|"; // the "1" of the game looks like an "i"
// The "x" can be read as "%". Without a real digit it needs the space, "Ixchel's Torment" has no quantity
const LEADING_QUANTITY = new RegExp(
  `^[^\\p{L}\\d|]*(?:(?=\\D{0,2}\\d)([${DIGITS}]{1,3})\\s?[xX×%]\\s*|([${DIGITS}]{1,3})\\s?[xX×%]\\s+)(?=\\S)`,
  "u",
);
// Runes that are close to the name are read as well, as a few odd characters
const LATER_QUANTITY = new RegExp(
  `^.*\\s([${DIGITS}]{1,3})[xX×]\\s+(?=\\p{L})`,
  "u",
);
const TRAILING_QUANTITY = new RegExp(
  `\\s(?:[xX×]\\s?([${DIGITS}]{1,3})|\\(([${DIGITS}]{1,3})\\))$`,
  "u",
);

function readNumber(text: string): number | null {
  const digits = text.replace(/[Iil|]/g, "1").replace(/[Oo]/g, "0");
  return /^[1-9]\d*$/.test(digits) ? Number(digits) : null;
}

/** Splits a line such as "3x Thaumaturgic Flux (Level 16)" into its parts. */
export function parseReward(line: string): RewardText {
  let name = line.trim();
  let quantity: number | null = null;

  const leading = LEADING_QUANTITY.exec(name) ?? LATER_QUANTITY.exec(name);
  const trailing = leading ? null : TRAILING_QUANTITY.exec(name);
  if (leading) {
    quantity = readNumber(leading[1] ?? leading[2]);
    name = name.slice(leading[0].length);
  } else if (trailing) {
    quantity = readNumber(trailing[1] ?? trailing[2]);
    name = name.slice(0, trailing.index);
  }

  const fullName = name;
  let level: RewardText["level"];
  const inBrackets = /\s*[([{]([^()[\]{}]*)[)\]}]?\s*$/.exec(name);
  if (inBrackets) {
    // An empty bracket is the border of the panel, and not a level
    if (/[\p{L}\p{N}]/u.test(inBrackets[1])) {
      level = readNumber(/\S+$/.exec(inBrackets[1])?.[0] ?? "");
    }
    name = name.slice(0, inBrackets.index);
  }
  // "Skill Level 20: Refutation" and "Support: Healing Runes"
  const colon = name.search(/[:：]/);
  if (colon !== -1) name = name.slice(colon + 1);

  return { quantity, name: name.trim(), fullName, level };
}

function toWords(text: string): string[] {
  return (
    text
      .normalize("NFD")
      .replace(/\p{M}|['’‘`´]/gu, "")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

export function buildRewardIndex(
  names: Record<RewardNamespace, Iterable<string>>,
): RewardIndex {
  const index: RewardIndex = { byKey: new Map(), words: new Set() };
  for (const ns of ["ITEM", "UNIQUE", "GEM"] as const) {
    for (const name of names[ns]) {
      const words = toWords(name);
      const key = words.join("");
      if (!key) continue;
      const known = index.byKey.get(key);
      if (known === undefined) {
        index.byKey.set(key, { ns, name });
      } else if (known?.name !== name) {
        index.byKey.set(key, null); // two items which look the same
      }
      for (const word of words) index.words.add(word);
    }
  }
  return index;
}

/**
 * Finds the item that a text names, and forgives a few misread letters.
 * Returns null instead of a guess when the text fits more than one item.
 */
export function findReward(
  index: RewardIndex,
  text: string,
): RewardMatch | null {
  const words = toWords(text);
  const key = words.join("");
  const exact = index.byKey.get(key);
  if (exact !== undefined) return exact;
  if (key.length < 6) return null;

  const maxErrors = Math.max(1, Math.floor(key.length * 0.15));
  let best: { key: string; match: RewardMatch | null } | null = null;
  let bestErrors = maxErrors + 1;
  for (const [candidate, match] of index.byKey) {
    if (Math.abs(candidate.length - key.length) > maxErrors) continue;
    const errors = distance(candidate, key);
    if (errors < bestErrors) {
      best = { key: candidate, match };
      bestErrors = errors;
    } else if (errors === bestErrors) {
      best = null;
    }
  }
  if (!best?.match) return null;

  // "Greater" is no misread "Lesser": a word that the game knows was read well
  const found = new Set(toWords(best.match.name));
  const isOther = words.some(
    (word) => word.length > 2 && index.words.has(word) && !found.has(word),
  );
  return isOther ? null : best.match;
}
