import { describe, expect, it } from "vitest";
import {
  buildRewardIndex,
  findReward,
  parseReward,
} from "@/web/screen-prices/reward-name";

describe("parseReward", () => {
  it.each([
    ["3x Gemcutter's Prism", 3, "Gemcutter's Prism"],
    ["1X Rune of Renown", 1, "Rune of Renown"],
    ["ix Warding Rune of Equinox", 1, "Warding Rune of Equinox"],
    ["lO x Orb of Transmutation", 10, "Orb of Transmutation"],
    ["2xOrb of Transmutation", 2, "Orb of Transmutation"],
    ["Orb of Transmutation x5", 5, "Orb of Transmutation"],
    ["Orb of Transmutation", null, "Orb of Transmutation"],
    ["Ixchel's Torment", null, "Ixchel's Torment"],
    // from pictures of the game, with some runes in front of the name
    ["be (57) 11 [8H HES IX Masterwork Rune", 1, "Masterwork Rune"],
    ["GEIR | EA 3x Chaos Orb", 3, "Chaos Orb"],
    ["5% Random Currency", 5, "Random Currency"],
  ])("reads the quantity of %s", (line, quantity, name) => {
    expect(parseReward(line)).toMatchObject({ quantity, name });
  });

  it("reads the level behind the name", () => {
    expect(parseReward("3x Thaumaturgic Flux (Level 16)")).toEqual({
      quantity: 3,
      name: "Thaumaturgic Flux",
      fullName: "Thaumaturgic Flux (Level 16)",
      level: 16,
    });
    expect(parseReward("Uncut Skill Gem").level).toBeUndefined();
    expect(parseReward("Uncut Skill Gem (Level ?)").level).toBeNull();
  });

  it("leaves out what is in front of a gem", () => {
    expect(parseReward("Support: Healing Runes").name).toBe("Healing Runes");
  });
});

describe("findReward", () => {
  const index = buildRewardIndex({
    ITEM: [
      "Greater Jeweller's Orb",
      "Lesser Jeweller's Orb",
      "Lesser Mind Rune",
      "Handwerkersphäre",
    ],
    UNIQUE: ["Olroth's Saga"],
    GEM: [],
  });

  it.each([
    ["Greater Jeweller’s Orb", "Greater Jeweller's Orb"],
    ["Greatcr Jewellers 0rb", "Greater Jeweller's Orb"],
    ["Handwerkersphire", "Handwerkersphäre"],
    ["Olroth’s Saga", "Olroth's Saga"],
  ])("finds %s", (text, name) => {
    expect(findReward(index, text)?.name).toBe(name);
  });

  it("does not guess", () => {
    expect(findReward(index, "Greater Mind Rune")).toBeNull();
    expect(findReward(index, "Runeshape Combinations")).toBeNull();
    expect(findReward(index, "")).toBeNull();
  });
});
