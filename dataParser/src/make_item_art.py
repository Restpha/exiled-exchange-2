"""Makes renderer/public/data/item-art.dat, the small pictures that the Ritual
prices compare with the screen: every omen, every unique item, and the currency
and such that the game also sells there.

Run it after items.ndjson got new omens or uniques (the app downloads the
pictures that are missing in the file, so this only saves it that download):

    pip install pillow
    python dataParser/src/make_item_art.py
"""

import base64
import gzip
import io
import json
import re
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

CELL = 12  # ART_CELL in renderer/src/web/screen-prices/item-art.ts
SOURCE = "https://repoe-fork.github.io/poe2/Art/"
ROOT = Path(__file__).parents[2] / "renderer"
DATA = ROOT / "public" / "data"
# For uniques that have the art of their base in items.ndjson, or more than one
UNIQUE_ART = ROOT / "src" / "web" / "screen-prices" / "unique-art.json"


def art_path(icon: str) -> str | None:
    """Returns the path of the art in the game files, from a URL of the CDN."""
    match = re.search(r"/gen/image/([^/]+)/", icon)
    if not match:
        return None
    text = match.group(1)
    text += "=" * (-len(text) % 4)
    return json.loads(base64.urlsafe_b64decode(text))[2]["f"]


# The same as in renderer/src/web/screen-prices/art-library.ts
CATEGORIES = {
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
}
# The picture does not tell which of them it is
NAMELESS = re.compile(r"^Legacy of |\(Level \d+\)$|^\[DNT")


def wanted_items() -> dict[str, tuple[int, int, bool]]:
    items = {}
    unique_art = json.loads(UNIQUE_ART.read_text("utf-8"))
    for line in (DATA / "en" / "items.ndjson").read_text("utf-8").splitlines():
        item = json.loads(line)
        name = item.get("refName", "")
        category = item.get("craftable", {}).get("category")
        is_wanted = item.get("namespace") == "UNIQUE" or (
            item.get("namespace") == "ITEM" and category in CATEGORIES
        )
        if not is_wanted or name == "INCOMPLETE" or NAMELESS.search(name):
            continue
        base = item.get("unique", {}).get("base")
        arts = unique_art.get(f"{name}|{base}") or unique_art.get(name)
        for art in arts or [art_path(item["icon"])]:
            if not art:
                continue
            is_goods = category in CATEGORIES and not name.startswith("Omen of ")
            items[art] = (item.get("w", 1), item.get("h", 1), is_goods)
    return items


def small_picture(art: str, w: int, h: int) -> bytes | None:
    url = SOURCE + urllib.request.quote(art) + ".webp"
    try:
        with urllib.request.urlopen(url, timeout=30) as response:
            image = Image.open(io.BytesIO(response.read())).convert("RGBA")
    except urllib.error.HTTPError as error:
        print(f"{error.code} {art}")
        return None
    # The game keeps the shape of the art and centers it in the cells
    scale = min(w * CELL / image.width, h * CELL / image.height)
    size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    canvas = Image.new("RGBA", (w * CELL, h * CELL))
    canvas.paste(
        image.resize(size, Image.Resampling.BOX),
        ((canvas.width - size[0]) // 2, (canvas.height - size[1]) // 2),
    )
    return canvas.tobytes()


def main() -> None:
    items = sorted(wanted_items().items())
    with ThreadPoolExecutor(8) as pool:
        pictures = list(pool.map(lambda i: small_picture(i[0], *i[1][:2]), items))
    found = [
        (art, size, picture)
        for (art, size), picture in zip(items, pictures, strict=True)
        if picture
    ]
    header = json.dumps(
        [
            {"art": art, "w": w, "h": h} | ({"isGoods": True} if is_goods else {})
            for art, (w, h, is_goods), _ in found
        ],
        separators=(",", ":"),
    ).encode()
    body = len(header).to_bytes(4, "little") + header
    body += b"".join(picture for _, _, picture in found)
    (DATA / "item-art.dat").write_bytes(gzip.compress(body, 9, mtime=0))
    print(f"{len(found)} of {len(items)} pictures")


if __name__ == "__main__":
    main()
