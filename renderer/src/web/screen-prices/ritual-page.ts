import type { FoundItem } from "./item-art";

/** How long a reroll gets to put other items in the window. */
const MAX_WAIT_MS = 2500;
const PAUSE_MS = 150;
/** The window can be hidden for a moment, so one look without it can be wrong. */
const MAX_MISSING = 3;
/** Deferred items can come back, and a tooltip can hide some at first. */
const MIN_NEW_SHARE = 0.25;

interface Favours {
  items: readonly FoundItem[];
}

function isSameItem(a: FoundItem, b: FoundItem): boolean {
  if (a.x !== b.x || a.y !== b.y || a.w !== b.w || a.h !== b.h) return false;
  if (!a.arts.length || !b.arts.length) {
    return a.arts.length === b.arts.length;
  }
  // An item in gray can be one of several, and turns gray without tribute
  return a.arts.some((art) => b.arts.includes(art));
}

function isSamePicture(
  a: readonly FoundItem[],
  b: readonly FoundItem[],
): boolean {
  return (
    a.length === b.length &&
    a.every((item) => b.some((other) => isSameItem(item, other)))
  );
}

function covers(area: FoundItem, { x, y }: FoundItem): boolean {
  return (
    x >= area.x && x < area.x + area.w && y >= area.y && y < area.y + area.h
  );
}

/** Whether the items are those after a reroll, not just fewer of the same. */
export function isNewPage(
  before: readonly FoundItem[],
  now: readonly FoundItem[],
): boolean {
  const known = now.filter((item) => item.arts.length);
  const added = known.filter(
    (item) =>
      !before.some(
        (old) =>
          isSameItem(old, item) || (!old.arts.length && covers(old, item)),
      ),
  );
  return added.length > 0 && added.length >= known.length * MIN_NEW_SHARE;
}

async function sleep(ms: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Looks at the window after a click beside the items, until it shows other
 * items that stay the same. Returns null when the window closed.
 */
export async function waitForPage<T extends Favours>(
  before: readonly FoundItem[],
  look: () => T | null,
  isCurrent: () => boolean,
): Promise<{ favours: T; isNew: boolean } | null> {
  const end = performance.now() + MAX_WAIT_MS;
  let last: T | null = null;
  let missing = 0;
  while (isCurrent()) {
    const favours = look();
    if (favours) {
      missing = 0;
      const isSettled = last && isSamePicture(last.items, favours.items);
      if (isSettled && isNewPage(before, favours.items)) {
        return { favours, isNew: true };
      }
    } else {
      missing += 1;
      if (missing >= MAX_MISSING) return null;
    }
    last = favours;
    if (performance.now() >= end) break;
    await sleep(PAUSE_MS);
  }
  return last && { favours: last, isNew: isNewPage(before, last.items) };
}
