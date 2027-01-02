import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FoundItem } from "@/web/screen-prices/item-art";
import { isNewPage, waitForPage } from "@/web/screen-prices/ritual-page";

const item = (x: number, ...arts: string[]): FoundItem => ({
  x,
  y: 0,
  w: 1,
  h: 1,
  arts,
});

const OLD = [item(0, "a"), item(1, "b"), item(2, "c")];
const NEW = [item(0, "d"), item(1, "e"), item(2, "c")];

describe("isNewPage", () => {
  it("sees other items", () => {
    expect(isNewPage(OLD, NEW)).toBe(true);
    expect(isNewPage([], NEW)).toBe(true);
  });

  it("ignores items that are gone, gray, or were not recognized", () => {
    expect(isNewPage(OLD, OLD)).toBe(false);
    expect(isNewPage(OLD, OLD.slice(1))).toBe(false);
    expect(isNewPage(OLD, [])).toBe(false);
    expect(isNewPage(OLD, [item(0, "a", "x"), item(1, "b")])).toBe(false);
    expect(isNewPage([item(0), ...OLD.slice(1)], OLD)).toBe(false);
    expect(isNewPage(OLD, [item(0), ...OLD.slice(1)])).toBe(false);
  });
});

describe("waitForPage", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Shows these pictures one after the other, and then the last one. */
  async function run(
    pictures: Array<FoundItem[] | null>,
    isCurrent = () => true,
  ) {
    let at = 0;
    const look = vi.fn(() => {
      const items = pictures[Math.min(at++, pictures.length - 1)];
      return items && { items };
    });
    const result = waitForPage(OLD, look, isCurrent);
    await vi.runAllTimersAsync();
    return { page: await result, looks: look.mock.calls.length };
  }

  it("waits until the new items stay the same", async () => {
    const { page, looks } = await run([OLD, null, OLD, NEW.slice(1), NEW]);
    expect(page).toEqual({ favours: { items: NEW }, isNew: true });
    expect(looks).toBe(6);
  });

  it("keeps the page when the click was no reroll", async () => {
    const { page } = await run([OLD]);
    expect(page).toEqual({ favours: { items: OLD }, isNew: false });
  });

  it("notices that the window closed", async () => {
    const { page, looks } = await run([OLD, null]);
    expect(page).toBeNull();
    expect(looks).toBe(4);
  });

  it("stops when something else began", async () => {
    const { looks } = await run([OLD], () => false);
    expect(looks).toBe(0);
  });
});
