import { computed, shallowRef, watch, type Ref } from "vue";
import { useI18n } from "vue-i18n";
import { Host } from "@/web/background/IPC";
import { useLeagues } from "@/web/background/Leagues";
import { displayRounding, usePoeninja } from "@/web/background/Prices";
import { loadArtLibrary } from "./art-library";
import { captureGame, type GameFrame } from "./capture";
import {
  cutRewardName,
  findPaperStrips,
  PANEL_SEARCH,
  SEARCH_WINDOW_HEIGHT,
} from "./expedition-panel";
import { recognizeItems } from "./item-art";
import {
  priceOfReward,
  priceOfVariants,
  type PriceOf,
  type PriceRange,
} from "./item-price";
import {
  blackBar,
  findRitualGrid,
  RITUAL_COLUMNS,
  RITUAL_ROWS,
} from "./ritual-window";
import {
  combinePrices,
  loadScoutPrices,
  scoutPriceOf,
  type ScoutPrices,
} from "./price-source";
import { readLine } from "./text-reader";
import {
  EXPEDITION_TARGET,
  RITUAL_TARGET,
  tierColor,
  type ScreenPricesWidget,
} from "./widget";

const NOTE_MS = 5000;
/** The game counts a hotkey that is held down as a new press again and again. */
const REPEAT_MS = 600;
/** How long the mouse wheel has to rest before the list is read again. */
const SCROLL_END_MS = 250;
/** How long the prices of poe.ninja wait for those of poe2scout. */
const SCOUT_WAIT_MS = 3000;
/** Below this many Divine Orbs nobody cares whether a price is right. */
const MIN_WARN = 0.5;

/** The places are in CSS pixels of the overlay. */
interface Place {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Mark extends Place {
  text: string;
  color: string | null;
  isBest?: boolean;
  isUnsure?: boolean;
}

/** The best reward of a list, of which only a part is on the screen. */
interface BestReward {
  text: string;
  color: string | null;
  value: number;
}

type Shown =
  | { type: "expedition"; marks: Mark[] }
  | { type: "ritual"; marks: Mark[]; window: Place };

async function timeout(ms: number): Promise<null> {
  return await new Promise((resolve) => {
    setTimeout(() => {
      resolve(null);
    }, ms);
  });
}

function isDoubtful(price: PriceRange | null): boolean {
  return price !== null && price.isUnsure && price.max >= MIN_WARN;
}

export function useScreenPrices(widget: Ref<ScreenPricesWidget>) {
  const { t } = useI18n();
  const { findPriceByQuery, autoCurrency, ensurePrices } = usePoeninja();

  const leagues = useLeagues();
  let scout: ScoutPrices = new Map();

  const shown = shallowRef<Shown | null>(null);
  const note = shallowRef<string | null>(null);
  /** From the hotkey on, until something other than scrolling hides it. */
  const isFollowing = shallowRef(false);
  const best = shallowRef<BestReward | null>(null);
  let scrollTimer: ReturnType<typeof setTimeout> | undefined;
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  let lastRun = 0;
  let lastPress = -Infinity;

  function showNote(text: string) {
    note.value = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      note.value = null;
    }, NOTE_MS);
  }

  function hide() {
    lastRun += 1; // a run that did not end yet shows nothing
    clearTimeout(scrollTimer);
    isFollowing.value = false;
    best.value = null;
    shown.value = null;
    note.value = null;
  }

  function followScroll() {
    lastRun += 1;
    shown.value = null;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      read("expedition", true);
    }, SCROLL_END_MS);
  }

  const priceOf: PriceOf = (query) => {
    // The other prices are in Divine Orbs
    if (query.name === "Divine Orb") return { value: 1, isUnsure: false };
    return combinePrices(
      widget.value.priceSource,
      findPriceByQuery(query),
      scoutPriceOf(scout, query),
    );
  };

  async function loadPrices(): Promise<boolean> {
    const league = leagues.selectedId.value;
    const { priceSource } = widget.value;
    scout = new Map();
    const waits = [ensurePrices()];
    if (league && priceSource !== "poe.ninja") {
      const download = loadScoutPrices(league);
      const prices =
        priceSource === "poe2scout"
          ? download
          : Promise.race([download, timeout(SCOUT_WAIT_MS)]);
      waits.push(
        prices.then((loaded) => {
          if (loaded) scout = loaded;
          return Boolean(loaded?.size);
        }),
      );
    }
    // poe.ninja also has the rate between the currencies
    const [hasNinja, hasScout = false] = await Promise.all(waits);
    if (priceSource === "poe2scout") return hasNinja && hasScout;
    return hasNinja;
  }

  function priceText({ min, max }: PriceRange): string {
    const text = (value: number) => {
      const { min: amount, currency } = autoCurrency(value);
      const unit = { div: "div", exalted: "ex", chaos: "c" }[currency];
      return `${displayRounding(amount)} ${unit}`;
    };
    return max > min * 1.05 ? `${text(min)} – ${text(max)}` : text(max);
  }

  function toggle(type: Shown["type"]) {
    const current = isFollowing.value ? "expedition" : shown.value?.type;
    hide();
    if (current === type) return;
    isFollowing.value = type === "expedition";
    read(type, false);
  }

  async function read(type: Shown["type"], isScrolled: boolean) {
    const isRitual = type === "ritual";
    const id = lastRun;
    let result: Shown | string;
    try {
      const frame = await captureGame();
      const [hasPrices, art] = await Promise.all([
        loadPrices(),
        isRitual ? loadArtLibrary() : null,
      ]);
      if (!hasPrices) {
        result = t("screen_prices.no_prices");
      } else {
        result = art
          ? readRitual(frame, art)
          : await readExpedition(frame, () => id === lastRun);
      }
    } catch (e) {
      result = t("screen_prices.failed", [(e as Error).message]);
    }
    if (id !== lastRun) return;
    if (typeof result === "string") {
      hide();
      if (!isScrolled) showNote(result);
    } else {
      shown.value = result;
    }
  }

  async function readExpedition(
    frame: GameFrame,
    isCurrent: () => boolean,
  ): Promise<Shown | string> {
    const { client } = frame;
    const area = {
      x: client.x + blackBar(client),
      y: client.y,
      width: Math.min(client.width, client.height * PANEL_SEARCH.width),
      height: client.height * PANEL_SEARCH.height,
    };
    const scale = SEARCH_WINDOW_HEIGHT / client.height;
    const strips = findPaperStrips(
      frame.read(area, scale),
      SEARCH_WINDOW_HEIGHT,
    );
    const image = frame.read(area);
    const toCss = window.innerHeight / client.height;

    const marks: Array<Mark & { value: number }> = [];
    let bestHere: BestReward | null = null;
    for (const strip of strips) {
      if (!isCurrent()) break;
      const inFrame = {
        x: strip.x / scale,
        y: strip.y / scale,
        width: strip.width / scale,
        height: strip.height / scale,
      };
      const name = cutRewardName(image, inFrame, client.height);
      if (!name) continue;
      const reward = priceOfReward(await readLine(name), priceOf);
      if (!reward) continue;
      const { price, isEach, isRandom, name: item, count } = reward;
      const amount = price ? priceText(price) : t("screen_prices.no_price");
      const text = price && isEach ? t("screen_prices.each", [amount]) : amount;
      // The most valuable item of a whole category is no likely reward
      const value = isRandom ? 0 : (price?.max ?? 0);
      const color =
        price && !isRandom ? tierColor(widget.value.tiers, value) : null;
      const isUnsure = !isRandom && isDoubtful(price);
      if (!isUnsure && value > (bestHere?.value ?? 0)) {
        const label = isEach ? item : `${count}x ${item}`;
        bestHere = {
          text: t("screen_prices.best_seen", [label, text]),
          color,
          value,
        };
      }
      marks.push({
        left: (area.x - client.x + inFrame.x + inFrame.width) * toCss,
        top: inFrame.y * toCss,
        width: 0,
        height: inFrame.height * toCss,
        text,
        color,
        isUnsure,
        value: isUnsure ? 0 : value,
      });
    }
    if (!marks.length) return t("screen_prices.no_expedition");
    if (isCurrent() && bestHere && bestHere.value > (best.value?.value ?? 0)) {
      best.value = bestHere;
    }
    const highest = best.value?.value ?? 0;
    return {
      type: "expedition",
      marks: marks.map((mark) => ({
        ...mark,
        isBest: highest > 0 && mark.value === highest,
      })),
    };
  }

  function readRitual(
    frame: GameFrame,
    { art, items }: Awaited<ReturnType<typeof loadArtLibrary>>,
  ): Shown | string {
    const { client } = frame;
    const image = frame.read(client);
    const grid = findRitualGrid(image);
    if (!grid) return t("screen_prices.no_ritual");

    const toCss = window.innerHeight / client.height;
    const place = (x: number, y: number, w: number, h: number): Place => ({
      left: (grid.left + x * grid.cell) * toCss,
      top: (grid.top + y * grid.cell) * toCss,
      width: w * grid.cell * toCss,
      height: h * grid.cell * toCss,
    });

    const { tiers } = widget.value;
    const marks: Mark[] = [];
    let unknown = 0;
    let reached = 0;
    for (const { x, y, w, h, arts } of recognizeItems(image, grid, art)) {
      if (!arts.length) {
        unknown += 1;
        marks.push({ ...place(x, y, w, h), text: "?", color: null });
        continue;
      }
      const variants = arts.flatMap((found) => items.get(found)!.variants);
      const price = priceOfVariants(variants, priceOf);
      const color = price && tierColor(tiers, price.max);
      if (!color) continue;
      reached += 1;
      // It can be any of these, so the lower price must be visible too
      const text = priceText(price) + (arts.length > 1 ? " ?" : "");
      const isUnsure = isDoubtful(price);
      marks.push({ ...place(x, y, w, h), text, color, isUnsure });
    }

    const notes = [];
    if (!reached && tiers.length) {
      const lowest = Math.min(...tiers.map((tier) => tier.min));
      notes.push(t("screen_prices.nothing_above", [lowest]));
    }
    if (unknown) notes.push(t("screen_prices.unknown_items", [unknown]));
    if (notes.length) showNote(notes.join(" · "));
    return {
      type: "ritual",
      marks,
      window: place(0, 0, RITUAL_COLUMNS, RITUAL_ROWS),
    };
  }

  Host.onEvent("MAIN->CLIENT::widget-action", ({ target }) => {
    if (target !== EXPEDITION_TARGET && target !== RITUAL_TARGET) return;
    if (!Host.isElectron) return;
    const isRepeat = performance.now() - lastPress < REPEAT_MS;
    lastPress = performance.now();
    if (!isRepeat) {
      toggle(target === RITUAL_TARGET ? "ritual" : "expedition");
    }
  });

  Host.onEvent("MAIN->OVERLAY::focus-change", (state) => {
    if (!state.game) hide();
  });

  Host.onEvent("MAIN->OVERLAY::game-input", (input) => {
    if (!shown.value && !isFollowing.value) return;
    if (input.type === "key") {
      const { expeditionKey, ritualKey } = widget.value;
      if (input.key === expeditionKey || input.key === ritualKey) return;
    } else if (input.type === "click" && shown.value?.type === "ritual") {
      // The items stay in their places until the window closes or is rerolled
      const { left, top, width, height } = shown.value.window;
      const x = input.x * window.innerWidth;
      const y = input.y * window.innerHeight;
      if (x >= left && x < left + width && y >= top && y < top + height) return;
    } else if (input.type === "wheel") {
      if (isFollowing.value) followScroll();
      return;
    }
    hide();
  });

  const isActive = computed(() => shown.value !== null || isFollowing.value);
  watch(
    isActive,
    (enabled) => {
      Host.sendEvent({
        name: "OVERLAY->MAIN::watch-input",
        payload: { enabled },
      });
    },
    { flush: "sync" },
  );

  return {
    shown,
    note,
    /** The best reward so far, while it is not among those on the screen. */
    bestElsewhere: computed(() => {
      const isHere =
        shown.value?.type === "expedition" &&
        shown.value.marks.some((mark) => mark.isBest);
      return isHere ? null : best.value;
    }),
    isVisible: computed(() => isActive.value || note.value !== null),
  };
}
