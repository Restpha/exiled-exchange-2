/** What was on the screen of a "Runeshape Combinations" list. */
export interface ListView {
  lines: string[];
  /** the places with a gold frame, which are the same in the whole list */
  gilded: number[];
}

/** The runes that the user took from one list. */
interface Choice {
  /** one for each time the list was scrolled */
  views: ListView[];
  runes: string[];
}

/** From one Remnant to the next takes less, and to the next map mostly more. */
const FORGET_MS = 4 * 60 * 1000;

/**
 * Whether these are parts of the same list. The game has one order for all
 * rewards, and Remnants often have some in common. Only parts of one list have
 * the same lines with no others in between. One line may not have been read.
 */
export function isSameList(a: ListView, b: ListView): boolean {
  if (a.gilded.join() !== b.gilded.join()) return false;
  const inA = a.lines.flatMap((line, i) => (b.lines.includes(line) ? [i] : []));
  const inB = b.lines.flatMap((line, i) => (a.lines.includes(line) ? [i] : []));
  if (!inA.length) return false;

  const around = (lines: string[], shared: number[]) => {
    const last = shared[shared.length - 1];
    return {
      before: shared[0],
      between: last - shared[0] + 1 - shared.length,
      after: lines.length - 1 - last,
    };
  };
  const [x, y] = [around(a.lines, inA), around(b.lines, inB)];
  let others = x.between + y.between;
  others += Math.min(x.before, y.before) + Math.min(x.after, y.after);
  // All of one is in the other one, which has more: a shorter list
  if (!x.before && !x.after) others += y.before + y.after;
  if (!y.before && !y.after) others += x.before + x.after;
  return others <= (inA.length >= 3 ? 1 : 0);
}

/**
 * Remembers which runes in a gold frame the user took, for each map. A rune
 * does not stack, so taking it again is worth nothing.
 */
export class TakenRunes {
  private readonly maps = new Map<number, Choice[]>();
  private lastUse = 0;

  /** `map` is a number of its own for each map, or 0 if it is not known. */
  take(map: number, views: ListView[], runes: string[], now: number) {
    // With another reward of the same list, the first one was not taken
    const others = this.choices(map, now).filter(
      (choice) =>
        !choice.views.some((a) => views.some((b) => isSameList(a, b))),
    );
    this.maps.set(map, [...others, { views, runes }]);
  }

  /** Returns the runes from all lists but this one. */
  get(map: number, now: number, view?: ListView): string[] {
    const runes = this.choices(map, now)
      .filter(
        ({ views }) => !view || !views.some((other) => isSameList(other, view)),
      )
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
