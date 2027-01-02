import { ITEMS_ITERATOR, type BaseType } from "@/assets/data";
import { Host } from "@/web/background/IPC";
import { ART_CELL, prepareArt, type ItemArt } from "./item-art";
import uniqueArt from "./unique-art.json";

/**
 * The art of uniques that have only that of their base in the game data, or
 * that exist with more than one. The key is the name, or "name|base".
 */
const UNIQUE_ART: Record<string, string[] | undefined> = uniqueArt;

/** The same as in `dataParser/src/make_item_art.py` */
const GOODS = new Set([
  "Breachstone",
  "BrequelFruit",
  "Currency",
  "ExpeditionLogbook",
  "Incubator",
  "MapFragment",
  "Omen",
  "PinnacleKey",
  "QuestItem",
  "SoulCore",
  "VaultKey",
]);
/** The picture does not tell which of them it is. */
const NAMELESS = /^Legacy of |\(Level \d+\)$|^\[DNT/;

/**
 * Whether it is currency or such. A Ritual sells mostly omens and uniques, and
 * these only as the extra reward of a map in the Rite of the Nameless.
 */
function isGoods({ namespace, refName }: BaseType): boolean {
  return namespace === "ITEM" && !refName.startsWith("Omen of ");
}

/** The items that a Ritual sells and that have a price. */
export interface RitualItem {
  icon: string;
  w: number;
  h: number;
  /** more than one when a unique exists with more than one base */
  variants: BaseType[];
  isGoods: boolean;
}

export interface ArtLibrary {
  art: ItemArt[];
  items: Map<string, RitualItem>;
}

/** Returns the path of the art in the game files, from a URL of the CDN. */
export function artPath(icon: string): string | null {
  const encoded = /\/gen\/image\/([^/]+)\//.exec(icon)?.[1];
  if (!encoded) return null;
  try {
    const json = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    return (JSON.parse(json) as [number, number, { f: string }])[2].f;
  } catch {
    return null;
  }
}

function artOf({ namespace, refName, icon, unique }: BaseType): string[] {
  const other =
    namespace === "UNIQUE" &&
    (UNIQUE_ART[`${refName}|${unique?.base}`] ?? UNIQUE_ART[refName]);
  if (other) return other;
  const art = artPath(icon);
  return art ? [art] : [];
}

export function ritualItems(
  bases: Iterable<BaseType>,
): Map<string, RitualItem> {
  const items = new Map<string, RitualItem>();
  for (const base of bases) {
    if (base.refName === "INCOMPLETE") continue;
    const { icon, w = 1, h = 1 } = base;
    for (const art of artOf(base)) {
      const item = items.get(art);
      if (item) {
        item.variants.push(base);
      } else {
        items.set(art, {
          icon,
          w,
          h,
          variants: [base],
          isGoods: isGoods(base),
        });
      }
    }
  }
  return items;
}

/** Reads the file that `dataParser/src/make_item_art.py` writes. */
export function readArtFile(file: Uint8Array): ItemArt[] {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let at = 4 + view.getUint32(0, true);
  const list = JSON.parse(
    new TextDecoder().decode(file.subarray(4, at)),
  ) as Array<{ art: string; w: number; h: number; isGoods?: boolean }>;
  const out: ItemArt[] = [];
  for (const { art, w, h, isGoods } of list) {
    const size = w * h * ART_CELL * ART_CELL * 4;
    const item = prepareArt(art, w, h, file.subarray(at, at + size));
    if (item) out.push(isGoods ? { ...item, isGoods } : item);
    at += size;
  }
  return out;
}

let library: { from: typeof ITEMS_ITERATOR; data: Promise<ArtLibrary> } | null =
  null;

export async function loadArtLibrary(): Promise<ArtLibrary> {
  // The game data is loaded again after a change of language
  if (library?.from !== ITEMS_ITERATOR) {
    library = { from: ITEMS_ITERATOR, data: load() };
    library.data.catch(() => (library = null));
  }
  return await library.data;
}

async function load(): Promise<ArtLibrary> {
  const items = ritualItems([
    ...ITEMS_ITERATOR('": "UNIQUE"'),
    ...[...ITEMS_ITERATOR('": "ITEM"')].filter(
      ({ namespace, refName, craftable }) =>
        namespace === "ITEM" &&
        GOODS.has(craftable?.category ?? "") &&
        !NAMELESS.test(refName),
    ),
  ]);
  const response = await fetch(`${import.meta.env.BASE_URL}data/item-art.dat`);
  if (!response.ok) throw new Error("item-art.dat is missing");
  const unzipped = new Response(
    response.body!.pipeThrough(new DecompressionStream("gzip")),
  );
  const art = readArtFile(new Uint8Array(await unzipped.arrayBuffer())).filter(
    (item) => items.has(item.art),
  );

  // Items that are newer than the file
  const known = new Set(art.map((item) => item.art));
  const missing = [...items].filter(
    ([path, { icon }]) => !known.has(path) && artPath(icon) === path,
  );
  const downloads = await Promise.allSettled(
    missing.map(async ([path, item]) => await downloadArt(path, item)),
  );
  for (const result of downloads) {
    if (result.status === "fulfilled" && result.value) art.push(result.value);
  }
  return { art, items };
}

async function downloadArt(
  path: string,
  { icon, w, h, isGoods }: RitualItem,
): Promise<ItemArt | null> {
  const response = await Host.proxy(icon.replace("https://", ""), {
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) return null;
  const image = await createImageBitmap(await response.blob());
  const width = w * ART_CELL;
  const height = h * ART_CELL;
  const context = new OffscreenCanvas(width, height).getContext("2d")!;
  context.imageSmoothingQuality = "high";
  const scale = Math.min(width / image.width, height / image.height);
  context.drawImage(
    image,
    (width - image.width * scale) / 2,
    (height - image.height * scale) / 2,
    image.width * scale,
    image.height * scale,
  );
  const { data } = context.getImageData(0, 0, width, height);
  const item = prepareArt(path, w, h, data);
  return item && { ...item, isGoods };
}
