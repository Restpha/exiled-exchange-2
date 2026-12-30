import { buildRewardIndex, findReward, parseReward } from "./reward-name";
import table from "./runeshapes.json";

interface Recipe {
  name: string;
  /** with "Skill Level 20: Skyfall", and 0 otherwise */
  level: number;
  quantity: number;
  runes: string[];
}

// The name of one recipe has its quantity in it, "5x Random Currency"
const RECIPES: Recipe[] = (table.recipes as Recipe[]).map((recipe) => {
  const { quantity, fullName } = parseReward(recipe.name);
  return quantity ? { ...recipe, name: fullName, quantity } : recipe;
});

/** The runes of the game, in alphabetical order. */
export const RUNES = [...new Set(RECIPES.flatMap(({ runes }) => runes))].sort();

const index = buildRewardIndex({
  ITEM: new Set(RECIPES.map(({ name }) => name)),
  UNIQUE: [],
  GEM: [],
});

function findRecipe(text: string): string | null {
  const name = findReward(index, text)?.name;
  if (!name) return null;
  // A misread letter is fine, but another level is another recipe
  const digits = (s: string) => s.replace(/\D/g, "");
  return digits(name) === digits(text) ? name : null;
}

/**
 * Returns the recipes that a line of the "Runeshape Combinations" list can
 * mean. A reward always has the same runes, so its name is all it takes.
 */
export function recipesOf(line: string, englishName?: string): string[][] {
  const { fullName, name, quantity, level } = parseReward(line);
  let found = findRecipe(fullName) ?? findRecipe(name);
  if (!found && englishName) {
    found =
      findRecipe(`${englishName} (Level ${level ?? ""})`) ??
      findRecipe(englishName);
  }
  let recipes = RECIPES.filter((recipe) => recipe.name === found);
  const gemLevel = Number(/(\d+)\s*[:：]/.exec(line)?.[1] ?? 0);
  for (const isRight of [
    (recipe: Recipe) => recipe.quantity === (quantity ?? 1),
    (recipe: Recipe) => recipe.level === gemLevel,
  ]) {
    if (recipes.some(isRight)) recipes = recipes.filter(isRight);
  }
  return recipes.map(({ runes }) => runes);
}
