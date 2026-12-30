/** The runes that the user took from one "Runeshape Combinations" list. */
interface Choice {
  /** the lines that were on the screen, which tell one list from another */
  lines: string[];
  runes: string[];
}

/** From one Remnant to the next takes less, and to the next map mostly more. */
const FORGET_MS = 4 * 60 * 1000;

/** Whether half of the lines are the same, as the list can be scrolled. */
function isSameList(a: string[], b: string[]): boolean {
  const same = a.filter((line) => b.includes(line)).length;
  return same > 0 && same >= Math.min(a.length, b.length) / 2;
}

/**
 * Remembers which runes in a gold frame the user took, for each map. A rune
 * does not stack, so taking it again is worth nothing.
 */
export class TakenRunes {
  private readonly maps = new Map<number, Choice[]>();
  private lastUse = 0;

  /** `map` is a number of its own for each map, or 0 if it is not known. */
  take(map: number, lines: string[], runes: string[], now: number) {
    // With another reward of the same list, the first one was not taken
    const others = this.choices(map, now).filter(
      (choice) => !isSameList(choice.lines, lines),
    );
    this.maps.set(map, [...others, { lines, runes }]);
  }

  /** Returns the runes from all lists but the one with these lines. */
  get(map: number, now: number, lines: string[] = []): string[] {
    const runes = this.choices(map, now)
      .filter((choice) => !isSameList(choice.lines, lines))
      .flatMap((choice) => choice.runes);
    return [...new Set(runes)];
  }

  clear() {
    this.maps.clear();
  }

  private choices(map: number, now: number): Choice[] {
    // Nothing else tells that the user is in another map by now
    if (map === 0 && now - this.lastUse > FORGET_MS) this.maps.delete(0);
    this.lastUse = now;
    return this.maps.get(map) ?? [];
  }
}
